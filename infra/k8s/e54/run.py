"""Plan local o una ejecución explícita de E5.4 en un kind desechable."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import time

from ..e53.compare.manifest import BASE, NS, generate
from ..e53.compare.run import LAB, ROOT, command, correlate, dump
from .profiles import FAULTS, PROFILES, duration
from .results import report

WORK = ROOT / "data/e54"
HERE = Path(__file__).resolve().parent
CLUSTER = "zenit-e54"
CONTEXT = "kind-" + CLUSTER
NODES = [CLUSTER + suffix for suffix in ("-control-plane", "-worker", "-worker2")]


def manifests(profile):
    duration(profile)
    setup, workers = generate("short", "keda", 6)
    for doc in setup:
        kind = doc["kind"]
        if kind == "ConfigMap" and doc["metadata"]["name"] == "ensayo":
            for name in ("worker.py", "profiles.py"):
                doc["data"][name] = (HERE / name).read_text()
        if kind in ("Deployment", "Job"):
            spec = doc["spec"]["template"]["spec"]
            spec["nodeSelector"] = {"kubernetes.io/hostname": NODES[1]}
            if kind == "Job":
                args = spec["containers"][0]["args"]
                args[0] = "ensayo.worker"
                if "short" in args:
                    args[args.index("short")] = profile
    detector = next(d for d in workers if d["kind"] == "StatefulSet")
    spec = detector["spec"]["template"]["spec"]
    spec["nodeSelector"] = {"zenit-e54-role": "reader"}
    spec["tolerations"] = [dict(key="zenit-e54", value="detector", effect="NoSchedule")]
    spec["topologySpreadConstraints"] = [dict(maxSkew=1, topologyKey="kubernetes.io/hostname",
                                              whenUnsatisfiable="DoNotSchedule",
                                              labelSelector={"matchLabels": {"app": "servicio"}})]
    return setup, workers


def prepare(folder, profile, live):
    folder.mkdir(parents=True, exist_ok=False)
    for name, items in zip(("base", "detector"), manifests(profile)):
        dump(folder / f"{name}.json", dict(apiVersion="v1", kind="List", items=items))
    config = dict(base=BASE, revision=command("git", "rev-parse", "HEAD").strip(),
                  dirty=bool(command("git", "status", "--porcelain")), partitions=6, cluster=CLUSTER)
    if live:
        data = Path(os.environ.get("ZENIT_SERIES_DIR", "/mnt/d/TFG-datos/external/comiset/e52/ready-a")).resolve()
        os.environ["ZENIT_SERIES_DIR"] = str(data)
        images = ["zenit-e53/" + tag for tag in ("detector:f48c890", "compare:v1", "warehouse:v1", "flink:v1")]
        config.update(manifest=hashlib.sha256((data / "manifest.json").read_bytes()).hexdigest(),
                      images={i: command("docker", "image", "inspect", "-f", "{{.Id}}", i).strip() for i in images},
                      cpus=command("nproc").strip(), memory=Path("/proc/meminfo").read_text().splitlines()[0])
    dump(folder / "plan.json", dict(profile=profile, stages=PROFILES[profile], seconds=duration(profile),
                                    configuration=config, live=live))
    print(folder, flush=True)


def k(*args, **kwargs):
    return command("kubectl", "--context", CONTEXT, "-n", NS, *args, **kwargs)


def get(*args):
    return json.loads(k("get", *args, "-o", "json"))


def guard(uid=None):
    identity = [command("docker", "inspect", "-f", "{{.Id}}", NODES[0]).strip(),
                get("namespace", "kube-system")["metadata"]["uid"]]
    if identity != (WORK / "lab/identity").read_text().splitlines():
        raise ValueError("Identidad del clúster incorrecta")
    if uid is not None and get("namespace", NS)["metadata"]["uid"] != uid:
        raise ValueError("El espacio de nombres ha cambiado")


def ready(obj):
    return "deletionTimestamp" not in obj["metadata"] and any(
        c["type"] == "Ready" and c["status"] == "True" for c in obj["status"].get("conditions", []))


def worker_id():
    worker, = json.loads(command("docker", "inspect", NODES[2]))
    labels = worker["Config"]["Labels"]
    if (labels.get("io.x-k8s.kind.cluster") != CLUSTER or labels.get("io.x-k8s.kind.role") != "worker"
            or worker["State"]["Paused"] or not worker["State"]["Running"]):
        raise ValueError("Nodo no disponible o ajeno a E5.4")
    return worker["Id"]


def now():
    return time.time_ns() // 1_000_000


def interrupt(profile, uid, start, pods, folder):
    guard(uid)
    if profile == "node":
        target = worker_id()
        assigned = get("pods", "--field-selector", "spec.nodeName=" + NODES[2])["items"]
        if any(p["metadata"].get("labels", {}).get("app") != "servicio" for p in assigned):
            raise ValueError("Hay otros servicios del ensayo en el segundo trabajador")
        if not any(p["spec"]["nodeName"] == NODES[2] for p in pods["servicio"]):
            raise ValueError("El nodo no tiene lectores")
    else:
        app = {"bus": "redpanda", "detector": "servicio"}[profile]
        pod = next(p for p in pods[app] if app == "redpanda" or p["metadata"]["name"] == "servicio-0")
        target = pod["metadata"]["name"]
        if get("pod", target)["metadata"]["uid"] != pod["metadata"]["uid"]:
            raise ValueError("Ha cambiado el pod")
    fault = dict(type=profile, target=target, ms=now())
    if not 900000 <= fault["ms"] - start <= 915000:
        raise ValueError("Se perdió el instante de la incidencia")
    if profile == "node":
        dump(folder / "fault.json", fault)
        # Una única pausa acotada del segundo trabajador de este kind.
        try:
            command("docker", "pause", target, timeout=8)
            time.sleep(60)
        finally:
            command("docker", "unpause", target, timeout=10)
        fault["resumed"] = now()
    else:
        fault.update(app=app, uid=pod["metadata"]["uid"])
        dump(folder / "fault.json", fault)
        k("delete", "pod", target, "--grace-period=1", "--wait=false")
    dump(folder / "fault.json", fault)
    return fault


def sample(folder):
    pods = {"servicio": [], "redpanda": []}
    for pod in get("pods")["items"]:
        app = pod["metadata"].get("labels", {}).get("app")
        if app in pods and ready(pod):
            pods[app].append(pod)
    desired = get("sts", "servicio")["spec"]["replicas"]
    memory = sum(int(command("docker", "exec", n, "cat", "/sys/fs/cgroup/memory.current", timeout=5))
                 for n in NODES)
    healthy = len(pods["servicio"]) == desired >= 3 and len(pods["redpanda"]) == 1
    row = dict(ms=now(), memory=memory, healthy=healthy, desired=desired, readers=len(pods["servicio"]))
    with (folder / "node.jsonl").open("a") as out:
        print(json.dumps(row), file=out)
    return pods, healthy


def wait(folder, names, limit, profile=None, uid=None):
    until, start, fault = time.monotonic() + limit, None, None
    while time.monotonic() < until:
        tick = time.monotonic()
        jobs = {j["metadata"]["name"]: j["status"] for j in get("jobs")["items"]}
        if any(jobs[n].get("failed") for n in names):
            raise RuntimeError(f"Trabajo fallido en {names}")
        if profile:
            pods, healthy = sample(folder)
            if profile in FAULTS and not start:
                try:
                    line = k("logs", "job/observar", "--tail=1", stderr=subprocess.DEVNULL).strip()
                    if line.startswith("{"):
                        start = json.loads(line)["start"]
                except subprocess.CalledProcessError:
                    pass  # El trabajo del observador aún puede estar pendiente.
            if start and not fault and now() >= start + 900000:
                if not healthy:
                    raise ValueError("Servicios inestables antes de la incidencia")
                fault = interrupt(profile, uid, start, pods, folder)
            elif fault and "restored" not in fault and healthy:
                if profile == "node":
                    restored = ready(get("node", NODES[2])) and worker_id() == fault["target"]
                else:
                    restored = any(p["metadata"]["uid"] != fault["uid"]
                                   and (profile == "bus" or p["metadata"]["name"] == fault["target"])
                                   for p in pods[fault["app"]])
                if restored:
                    if profile != "node":
                        fault["replacement"] = next(p["metadata"]["uid"] for p in pods[fault["app"]]
                                                    if profile == "bus" or p["metadata"]["name"] == fault["target"])
                    fault["restored"] = now()
                    dump(folder / "fault.json", fault)
        if all(jobs[n].get("succeeded") == 1 for n in names):
            return
        time.sleep(max(0, tick + (5 if profile else 2) - time.monotonic()))
    raise TimeoutError(names)


def start(name):
    k("patch", "job", name, "--type=merge", "-p", '{"spec":{"suspend":false}}')


def execute(folder, profile):
    guard()
    k("create", "namespace", NS)
    uid = get("namespace", NS)["metadata"]["uid"]
    (folder / "uid").write_text(uid)
    k("create", "-f", folder / "base.json")
    services = ("redpanda", "warehouse", "flink-jobmanager", "flink-taskmanager")
    k("wait", "--for=condition=available", *(f"deployment/{s}" for s in services), "--timeout=150s", timeout=175)
    start("preparar")
    wait(folder, ["preparar"], 120)
    k("create", "-f", folder / "detector.json")
    k("scale", "deployment", "eventos", "avisos", "--replicas=1")
    k("wait", "--for=condition=Ready", "scaledobject/detector", "--timeout=60s", timeout=70)
    k("rollout", "status", "sts/servicio", "--timeout=90s", timeout=100)
    members = k("exec", "servicio-0", "-c", "servicio", "--", "env", "PYTHONPATH=/app",
                "python", "/tools/control.py", "ready", "6", "3", timeout=70)
    dump(folder / "members.json", json.loads(members))
    start("observar")
    start("emitir")
    wait(folder, ["emitir", "observar"], duration(profile) + 1800, profile, uid)
    (folder / "lag.jsonl").write_text(k("logs", "job/observar"))
    dump(folder / "hpa.json", get("hpa", "keda-hpa-detector"))
    k("delete", "scaledobject", "detector", "--wait=true", timeout=60)
    k("wait", "--for=delete", "hpa/keda-hpa-detector", "--timeout=40s", timeout=50)
    k("scale", "sts", "servicio", "--replicas=0")
    k("wait", "--for=delete", "pod", "-l", "app=servicio", "--timeout=90s", timeout=100)
    correlate(folder, client=k, context=CONTEXT)
    k("scale", "deployment", "campanas", "--replicas=1")
    start("comprobar")
    wait(folder, ["comprobar"], 1800)
    dump(folder / "audit.json", json.loads(k("logs", "job/comprobar").splitlines()[-1]))
    guard(uid)
    dump(folder / "report.json", report(folder))


def terminate(signum, frame):
    raise InterruptedError(f"Señal {signum}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("plan", "run"))
    parser.add_argument("profile", choices=PROFILES)
    parser.add_argument("id")
    parser.add_argument("--hardware-prestado", action="store_true")
    args = parser.parse_args()
    live = args.action == "run"
    if live != args.hardware_prestado or not re.fullmatch("[a-z][a-z0-9-]{0,40}", args.id):
        parser.error("Usa un identificador nuevo y --hardware-prestado solo para run")
    os.chdir(ROOT)
    os.umask(0o077)
    os.environ["KUBECONFIG"] = str(WORK / "lab/config")
    os.environ["PATH"] = str(ROOT / "data/e5/bin") + ":" + os.environ["PATH"]
    folder = WORK / "runs" / args.id
    prepare(folder, args.profile, live)
    if not live:
        return
    signal.signal(signal.SIGTERM, terminate)
    subprocess.run(["bash", LAB, "up-endurance"], check=True)
    try:
        subprocess.run(["bash", LAB, "operator-endurance"], check=True)
        execute(folder, args.profile)
    except (Exception, KeyboardInterrupt) as exc:
        (folder / "error.txt").write_text(repr(exc))
        for name in ("preparar", "observar", "emitir", "comprobar"):
            try:
                (folder / f"{name}.log").write_text(k("logs", "job/" + name, stderr=subprocess.STDOUT))
            except subprocess.SubprocessError:
                pass
        raise
    finally:
        subprocess.run(["bash", LAB, "down-endurance"], check=True)


if __name__ == "__main__":
    main()
