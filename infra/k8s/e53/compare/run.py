"""E5.3d. Un clúster efímero propio por serie y un espacio limpio por ejecución."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import time

if __package__:
    from .manifest import BASE, HERE, K8S, NS, PARTITIONS, save
else:
    from manifest import BASE, HERE, K8S, NS, PARTITIONS, save

ROOT = K8S.parents[1]
LAB = K8S / "e53/lab.sh"
NODE = "zenit-scale-control-plane"
WORK = ROOT / "data/e53d"
STEPS = ("p1_06_flujo", "p1_08_emision", "p2_02_flujo", "p2_04_emision", "p3_01_flujo", "p3_03_emision")


def schedule(kind, partitions):
    if kind == "pilot":
        return [("pilot", 1, mode) for mode in ("fixed", "keda")]
    if kind != "matrix" or partitions not in PARTITIONS:
        raise ValueError("Serie desconocida")
    rows = [("reference", 0, "fixed")]
    for pair in range(1, 4):
        order = ["fixed", "keda"]
        if (pair + PARTITIONS.index(partitions)) % 2 == 0:
            order.reverse()
        rows.extend(("short", pair, mode) for mode in order)
    return rows


def command(*args, timeout=30, **kwargs):
    return subprocess.check_output(args, timeout=timeout, text=True, **kwargs)


def k(*args, **kwargs):
    return command("kubectl", "--context", "kind-zenit-scale", "-n", NS, *args, **kwargs)


def get(*args):
    return json.loads(k("get", *args, "-o", "json"))


def dump(path, obj):
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False, sort_keys=True) + "\n")


def identity():
    found = [command("docker", "inspect", "-f", "{{.Id}}", NODE).strip(),
             get("namespace", "kube-system")["metadata"]["uid"]]
    if found != (ROOT / "data/e53/identity").read_text().splitlines():
        raise ValueError("Clúster de E5.3 distinto del esperado")


def start(job):
    k("patch", "job", job, "--type=merge", "-p", '{"spec":{"suspend":false}}')


def sample(mode):
    # La CPU del nodo incluye bus, almacén, operador y la propia instrumentación.
    cpu, memory = command("docker", "exec", NODE, "sh", "-c",
                          """awk '/^usage_usec / {print $2}' /sys/fs/cgroup/cpu.stat
                          cat /sys/fs/cgroup/memory.current""").split()
    stamp = time.time_ns() // 1_000_000
    pods = get("pods")["items"]
    ready = 0
    for pod in pods:
        for c in pod["status"].get("containerStatuses", []):
            if c["restartCount"]:
                raise RuntimeError(f"Reinicio de {pod['metadata']['name']}")
            if c["name"] == "servicio" and c["ready"] and "deletionTimestamp" not in pod["metadata"]:
                ready += 1
    desired = get("statefulset", "servicio")["spec"]["replicas"]
    if mode == "keda":
        hpa = get("hpa", "keda-hpa-detector")
        if any(c["type"] == "ScalingActive" and c["status"] == "False"
               for c in hpa["status"].get("conditions", [])):
            raise ValueError("Métrica inactiva en el HPA")
    return dict(ms=stamp, cpu_us=int(cpu), memory=int(memory), ready=ready, desired=desired)


def wait_jobs(folder, names, limit, mode=None):
    until = time.monotonic() + limit
    while time.monotonic() < until:
        tick = time.monotonic()
        if mode:
            with (folder / "node.jsonl").open("a") as out:
                print(json.dumps(sample(mode)), file=out)
        jobs = {j["metadata"]["name"]: j["status"] for j in get("jobs")["items"]}
        if any(jobs[n].get("failed") for n in names):
            raise RuntimeError(f"Ha fallado un trabajo de {names}")
        if all(jobs[n].get("succeeded") == 1 for n in names):
            return
        time.sleep(max(0, tick + (5 if mode else 2) - time.monotonic()))
    raise TimeoutError(names)


def correlate(folder, *, client=k, context="kind-zenit-scale"):
    # Se reutilizan las seis consultas congeladas de v4, fuera del intervalo de detección.
    files = [f"{s}{suffix}.sql" for s in STEPS for suffix in ("-comun", "")]
    archive = subprocess.check_output(["tar", "-C", WORK / "sql", "-cf", "-", *files])
    subprocess.run(["kubectl", "--context", context, "-n", NS, "exec", "-i",
                    "deploy/flink-jobmanager", "--", "tar", "-xf", "-", "-C", "/tmp"],
                   input=archive, check=True, timeout=40)
    for step in STEPS:
        log = client("exec", "deploy/flink-jobmanager", "--", "./bin/sql-client.sh", "-i", f"/tmp/{step}-comun.sql",
                "-f", f"/tmp/{step}.sql", stderr=subprocess.STDOUT, timeout=1200)
        (folder / f"{step}.log").write_text(log)
        if ("[ERROR]" in log or "Could not execute SQL" in log
                or "Complete execution of the SQL update statement" not in log):
            raise RuntimeError(f"Error de Flink en {step}")


def execute(folder, profile, mode, partitions):
    identity()
    k("create", "namespace", NS)
    uid = get("namespace", NS)["metadata"]["uid"]
    (folder / "uid").write_text(uid)
    print(f"{folder.name} · {partitions} particiones", flush=True)
    k("create", "-f", folder / "base.json")
    services = ["redpanda", "warehouse"]
    if profile != "pilot":
        services.extend(["flink-jobmanager", "flink-taskmanager"])
    k("wait", "--for=condition=available", *(f"deployment/{s}" for s in services), "--timeout=150s", timeout=175)
    start("preparar")
    wait_jobs(folder, ["preparar"], 120)
    k("create", "-f", folder / "detector.json")
    k("scale", "deployment", "eventos", "avisos", "--replicas=1")
    if mode == "keda":
        k("wait", "--for=condition=Ready", "scaledobject/detector", "--timeout=60s", timeout=70)
    k("rollout", "status", "sts/servicio", "--timeout=90s", timeout=100)
    members = k("exec", "servicio-0", "-c", "servicio", "--", "env", "PYTHONPATH=/app",
                "python", "/tools/control.py", "ready", str(partitions), "6" if mode == "fixed" else "3", timeout=70)
    dump(folder / "members.json", json.loads(members))
    start("observar")
    start("emitir")
    wait_jobs(folder, ["emitir", "observar"], 120 if profile == "pilot" else 3600, mode)
    (folder / "lag.jsonl").write_text(k("logs", "job/observar"))
    if mode == "keda":
        dump(folder / "hpa.json", get("hpa", "keda-hpa-detector"))
        dump(folder / "events.json", get("events", "--field-selector", "involvedObject.name=keda-hpa-detector"))
        k("delete", "scaledobject", "detector", "--wait=true", timeout=60)
        k("wait", "--for=delete", "hpa/keda-hpa-detector", "--timeout=40s", timeout=50)
    k("scale", "sts", "servicio", "--replicas=0")
    k("wait", "--for=delete", "pod", "-l", "app=servicio", "--timeout=90s", timeout=100)
    if profile != "pilot":
        correlate(folder)
    k("scale", "deployment", "campanas", "--replicas=1")
    start("comprobar")
    wait_jobs(folder, ["comprobar"], 120 if profile == "pilot" else 1800)
    dump(folder / "audit.json", json.loads(k("logs", "job/comprobar").splitlines()[-1]))
    identity()
    if get("namespace", NS)["metadata"]["uid"] != uid:
        raise ValueError("Ha cambiado el espacio de nombres")
    k("delete", "namespace", NS, "--timeout=150s", timeout=165)


def diagnostics(folder):
    for name in ("preparar", "emitir", "observar", "comprobar", "servicio", "eventos", "avisos"):
        args = ["-l", f"app={name}", "--prefix"] if name in ("servicio", "eventos", "avisos") else [f"job/{name}"]
        try:
            (folder / f"{name}.log").write_text(k("logs", *args, "--tail=50", stderr=subprocess.STDOUT, timeout=6))
        except subprocess.SubprocessError:
            pass


def prepare(kind, series_id, n):
    suite = WORK / "runs" / series_id
    suite.mkdir(parents=True, exist_ok=False)
    rows = schedule("matrix" if kind == "plan" else kind, n)
    dump(suite / "plan.json", dict(kind=kind, partitions=n, base=BASE, rows=rows,
                                  revision=command("git", "rev-parse", "HEAD").strip(),
                                  dirty=bool(command("git", "status", "--porcelain"))))
    runs = []
    for profile, pair, mode in rows:
        folder = suite / f"{profile}-{pair}-{mode}"
        folder.mkdir()
        save(folder, profile, mode, n)
        runs.append((folder, profile, mode))
    print(suite, flush=True)
    if kind == "plan":
        return suite, runs
    inputs = Path(os.environ.get("ZENIT_SERIES_DIR", "/mnt/d/TFG-datos/external/comiset/e52/ready-a")).resolve()
    os.environ["ZENIT_SERIES_DIR"] = str(inputs)
    images = ["zenit-e53/detector:f48c890", "zenit-e53/compare:v1", "zenit-e53/warehouse:v1"]
    if kind == "matrix":
        images.append("zenit-e53/flink:v1")
    dump(suite / "environment.json", dict(
        manifest=hashlib.sha256((inputs / "manifest.json").read_bytes()).hexdigest(),
        images={i: command("docker", "image", "inspect", "-f", "{{.Id}}", i).strip() for i in images},
        cpu=command("nproc").strip(), memory=Path("/proc/meminfo").read_text().splitlines()[0]))
    return suite, runs


def process(suite, runs, n):
    for folder, profile, mode in runs:
        try:
            execute(folder, profile, mode, n)
        except Exception:
            diagnostics(folder)
            raise
        from results import measure
        report = measure(folder, profile, mode, n)
        dump(folder / "metrics.json", report)
        if not report["valid"]:
            raise ValueError(f"{folder.name}: emisor fuera de tolerancia")
    from results import compare
    dump(suite / "comparison.json", compare(suite))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=("plan", "pilot", "matrix"))
    parser.add_argument("id", type=str)
    parser.add_argument("--partitions", type=int, choices=PARTITIONS, default=6)
    args = parser.parse_args()
    if not re.fullmatch("[a-z][a-z0-9-]{0,30}", args.id):
        parser.error("Identificador de serie inválido")
    os.chdir(ROOT)
    os.umask(0o077)
    os.environ["KUBECONFIG"] = str(ROOT / "data/e53/config")
    os.environ["PATH"] = str(ROOT / "data/e5/bin") + ":" + os.environ["PATH"]
    n = args.partitions
    suite, runs = prepare(args.kind, args.id, n)
    if args.kind == "plan":
        return
    subprocess.run(["bash", LAB, "up-compare", args.kind], check=True)
    try:
        subprocess.run(["bash", LAB, "operator"], check=True)
        process(suite, runs, n)
    finally:
        subprocess.run(["bash", LAB, "down"], check=True)


if __name__ == "__main__":
    main()
