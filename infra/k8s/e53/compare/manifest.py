"""Manifiestos de E5.3d. Solo se leen ficheros locales y objetos Git inmutables."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

import yaml

HERE = Path(__file__).resolve().parent
K8S = HERE.parents[1]
BASE = "93de01cbbad1f95cb9efc17306d1438c31fa6d6a"
NS = "e53-compara"
PARTITIONS = (6, 12, 24)
IMAGE = "zenit-e53/compare:v1"


def pinned(name):
    return subprocess.check_output(["git", "show", f"{BASE}:infra/k8s/zenit/{name}"], cwd=K8S)


def render(chart, *opts):
    data = subprocess.check_output(["helm", "template", "e53", chart, "-n", NS, *opts], timeout=20)
    return list(yaml.safe_load_all(data))


def generate(profile, mode, partitions):
    if (profile not in ("pilot", "reference", "short") or mode not in ("fixed", "keda")
            or partitions not in PARTITIONS or (profile == "reference" and mode != "fixed")):
        raise ValueError("Configuración fuera del protocolo")
    fixed, pilot = mode == "fixed", profile == "pilot"
    readers = 6 if fixed else 3
    with tempfile.TemporaryDirectory() as tmp:
        chart = Path(tmp) / "zenit"
        shutil.copytree(K8S / "zenit", chart, ignore=shutil.ignore_patterns("__pycache__"))
        for name in ("templates/v4.yaml", "v4/ensayo.py", "v4/referencia.json", "v4/comun.py"):
            (chart / name).parent.mkdir(exist_ok=True)
            (chart / name).write_bytes(pinned(name))
        shutil.copyfile(HERE / "job.py", chart / "v4/job.py")
        opts = (f"load.enabled=true,load.transport={str(pilot).lower()},v4.image={IMAGE},"
                f"v4.perfil={profile},v4.procesos={readers},images.warehouse=zenit-e53/warehouse:v1,"
                "images.flink=zenit-e53/flink:v1,images.redpanda=redpandadata/redpanda:v25.2.1")
        docs = render(chart, "--set", opts, "-s", "templates/services.yaml", "-s", "templates/tasks.yaml",
                      "-s", "templates/v4.yaml")
    setup = []
    for doc in docs:
        kind, name = doc["kind"], doc["metadata"]["name"]
        if kind == "StatefulSet":
            continue  # Solo se despliega el detector del perfil E5.3.
        if kind == "ConfigMap" and name == "tasks":
            doc["data"]["common.py"] += f'\nTOPICS["raw.host.windows"] = {partitions}\n'
        if kind == "Job":
            args = doc["spec"]["template"]["spec"]["containers"][0]["args"]
            if args[0] != "ensayo.ensayo":
                raise ValueError(f"Trabajo desconocido: {name}")
            args[0] = "ensayo.job"
        if kind == "Deployment" and name == "redpanda":
            args = doc["spec"]["template"]["spec"]["containers"][0]["args"]
            index = args.index("--advertise-kafka-addr=PLAINTEXT://redpanda:29092")
            args[index] = f"--advertise-kafka-addr=PLAINTEXT://redpanda.{NS}.svc.cluster.local:29092"
        if kind == "PersistentVolumeClaim":
            doc["spec"]["resources"]["requests"]["storage"] = "32Gi"
        setup.append(doc)
    detector = HERE.parent / "chart"
    setup.append({"apiVersion": "v1", "kind": "ConfigMap", "metadata": {"name": "scale-tools"},
                  "immutable": True, "data": {"control.py": (detector / "control.py").read_text()}})
    workers = render(detector, "-f", HERE.parent / "policy.yaml", "--set",
                     f"partitions={partitions},replicas={readers},keda.enabled={str(not fixed).lower()}",
                     "-s", "templates/detector.yaml")
    return setup, workers


def save(folder, profile, mode, partitions):
    for name, docs in zip(("base", "detector"), generate(profile, mode, partitions)):
        (folder / f"{name}.json").write_text(json.dumps({"apiVersion": "v1", "kind": "List", "items": docs},
                                                      ensure_ascii=False, sort_keys=True, indent=2))
