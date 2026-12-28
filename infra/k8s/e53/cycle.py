"""Control local del ciclo corto y verificación independiente de las evidencias guardadas."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import time

if __package__:
    from .probe import RULE, ensure
else:
    from probe import RULE, ensure

HERE = Path(__file__).resolve().parent
KUBE = ["kubectl", "--context", "kind-zenit-scale", "-n", "e53-ciclo"]
METRIC = "s0-kafka-raw-host-windows"
STAGES = {"start": (1, 0), "pending": (2, 3006), "shared": (2, 0), "down": (1, 0), "final": (1, 0)}


def get(*args):
    return json.loads(subprocess.check_output([*KUBE, "--request-timeout=8s", "get", *args], timeout=10))


def snapshot(stage):
    readers, target = STAGES[stage]
    until = time.monotonic() + (35 if stage == "pending" else 15)
    while True:
        response = get("--raw", f"/apis/external.metrics.k8s.io/v1beta1/namespaces/e53-ciclo/{METRIC}"
                       "?labelSelector=scaledobject.keda.sh%2Fname%3Ddetector")
        item, = response["items"]
        ensure(item["metricName"] == METRIC, item)
        value = item["value"]
        lag = float(value[:-1]) / 1000 if value.endswith("m") else float(value)
        hpa = get("hpa", "keda-hpa-detector", "-o", "json")
        sts = get("statefulset", "servicio", "-o", "json")
        if (lag == target and hpa["status"].get("desiredReplicas") == readers
                and sts["spec"]["replicas"] == readers and sts["status"].get("readyReplicas") == readers):
            pods = get("pods", "-l", "app=servicio", "-o", "json")["items"]
            if len(pods) == readers:
                return {"lag": int(lag), "hpa": hpa, "statefulset": sts, "pods": pods}
        if time.monotonic() >= until:
            raise TimeoutError((stage, lag, hpa["status"], sts["status"]))
        time.sleep(1)


def live(folder):
    lab = HERE.parents[2] / "data/e53"
    ensure(os.environ.get("KUBECONFIG") == str(lab / "config"), "Se requiere el kubeconfig aislado")
    node, cluster = (lab / "identity").read_text().splitlines()
    ensure(node == subprocess.check_output(["docker", "inspect", "-f", "{{.Id}}",
                                            "zenit-scale-control-plane"], text=True).strip()
           and cluster == get("namespace", "kube-system", "-o", "json")["metadata"]["uid"],
           "Clúster distinto del laboratorio")
    probe = (HERE / "probe.py").read_text()
    command = [*KUBE, "exec", "-i", "servicio-0", "-c", "servicio", "--",
               "env", "PYTHONPATH=/app:/tools", "python", "-u", "-c", probe]
    with subprocess.Popen(command, text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
        try:
            for stage in STAGES:
                line = proc.stdout.readline()
                ensure(line, f"Sonda interrumpida en {stage}")
                result = json.loads(line)
                ensure(result["stage"] == stage, result)
                data = snapshot(stage)
                (folder / f"{stage}.json").write_text(json.dumps({**data, "probe": result}, indent=2))
                print(stage, "cola", data["lag"], "lectores", len(data["pods"]), flush=True)
                if stage != "final":
                    print(stage, file=proc.stdin, flush=True)
            ensure(proc.wait(timeout=10) == 0, "Fallo al cerrar la sonda")
        finally:
            if proc.poll() is None:
                proc.terminate()
    events = get("events", "--field-selector",
                 "involvedObject.name=keda-hpa-detector,reason=SuccessfulRescale", "-o", "json")
    (folder / "events.json").write_text(json.dumps(events, indent=2))


def check_hpa(hpa, readers):
    spec = hpa["spec"]
    ensure(spec["scaleTargetRef"] == {"apiVersion": "apps/v1", "kind": "StatefulSet", "name": "servicio"}
           and (spec["minReplicas"], spec["maxReplicas"]) == (1, 6), "Destino o límites del HPA")
    metric, = spec["metrics"]
    ensure(metric["external"]["metric"]["name"] == METRIC and
           metric["external"]["target"]["type"] == "AverageValue" and
           metric["external"]["target"]["averageValue"] in ("2000", "2k"), "Objetivo")
    for direction, window, period in (("scaleUp", 0, 15), ("scaleDown", 30, 30)):
        behavior = spec["behavior"][direction]
        ensure(behavior["stabilizationWindowSeconds"] == window and
               behavior["policies"] == [{"type": "Pods", "value": 1, "periodSeconds": period}], direction)
    ensure(hpa["status"]["desiredReplicas"] == readers, "Objetivo de réplicas")


def changes(events, uid):
    """El HPA debe ser el autor de ambos cambios en el orden previsto."""
    ordered = sorted((e for e in events if e["involvedObject"]["uid"] == uid),
                     key=lambda e: e["firstTimestamp"])
    ensure(len(ordered) == 2, "Número inesperado de cambios del HPA")
    sizes = []
    for event, expected in zip(ordered, (2, 1)):
        ensure(event["reason"] == "SuccessfulRescale" and event["count"] == 1
               and event["reportingComponent"] == "horizontal-pod-autoscaler"
               and event["message"].startswith(f"New size: {expected};"), f"Falta el cambio automático a {expected}")
        sizes.append(expected)
    return sizes


def summarize(folder):
    def read(name):
        return json.loads((folder / f"{name}.json").read_text())

    hashes = {name: hashlib.sha256((folder / name).read_bytes()).hexdigest()
              for name in ("bus.yaml", "detector.yaml")}
    ensure((folder / "manifests.sha256").read_text().splitlines() ==
           [f"{v}  {k}" for k, v in hashes.items()], "Han cambiado los manifiestos")
    summary = {"sha256": hashes, "target": 2000, "stages": []}
    uid, probes = {}, {}
    for stage, (readers, lag) in STAGES.items():
        data = read(stage)
        probes[stage] = probe = data["probe"]
        ensure((probe["stage"], data["lag"]) == (stage, lag), stage)
        check_hpa(data["hpa"], readers)
        sts = data["statefulset"]
        ensure(sts["spec"]["replicas"] == sts["status"]["readyReplicas"] == readers, stage)
        pods = {p["metadata"]["name"]: p for p in data["pods"]}
        ensure(set(pods) == {f"servicio-{n}" for n in range(readers)}, "Lectores inesperados")
        for obj in [sts, data["hpa"], *pods.values()]:
            meta = obj["metadata"]
            ensure(meta["namespace"] == "e53-ciclo" and
                   uid.setdefault(meta["name"], meta["uid"]) == meta["uid"], "Recurso sustituido")
        for pod in pods.values():
            container, = pod["status"]["containerStatuses"]
            ensure(container["ready"] and container["restartCount"] == 0, "Lector reiniciado")
        row = {"stage": stage, "lag": lag, "readers": readers}
        if stage in ("start", "shared", "down"):
            parts = probe["members"]
            ensure(len(parts) == readers and all(parts) and
                   sorted(p for group in parts for p in group) == list(range(6)), "Reparto incorrecto")
            row["partitions_per_reader"] = sorted(map(len, parts))
        if stage in ("start", "shared", "final"):
            step = {"start": 1, "shared": 2, "final": 3}[stage]
            ensure(probe["state"] == [step] * 6, "Secuencia incompleta")
            row.update(step=step, offsets=probe["offsets"])
        summary["stages"].append(row)
    held = probes["pending"]
    ensure(held["pending"] == 3000 and held["committed"] == probes["start"]["offsets"]
           and held["high"] == [502] * 6 and
           sum(held["high"]) - sum(held["committed"]) == STAGES["pending"][1], "Lote incorrecto")
    summary["transaction"] = held
    ensure(probes["start"]["offsets"] == [1] * 6, "Entrada no vacía al inicio")
    middle = probes["shared"]["offsets"]
    ensure(middle == [504] * 6, "Posición tras la transacción")
    end = probes["final"]
    ensure(end["offsets"] == [v + 1 for v in middle], "Posición al cierre")
    alerts = end["sequence_alerts"]
    ensure(end["unique"] == 3018 and end["rejected"] == 0 and end["rule"] == RULE
           and len(alerts) == 6 and set(alerts.values()) == {1}, "Salidas incorrectas")
    summary["hpa_changes"] = changes(read("events")["items"], uid["keda-hpa-detector"])
    return {**summary, "unique": end["unique"], "rejected": end["rejected"],
            "rule": RULE, "sequence_alerts": alerts, "observed_restarts": 0}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    if args.live:
        live(args.folder)
    output = json.dumps(summarize(args.folder), indent=2, sort_keys=True)
    if args.live:
        (args.folder / "report.json").write_text(output + "\n")
    else:
        print(output)
