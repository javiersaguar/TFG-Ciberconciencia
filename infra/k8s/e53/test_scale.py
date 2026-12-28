"""Pruebas locales de E5.3a/b. No requieren Docker, clúster ni datos de ataques."""
import hashlib
import json
import shutil
import subprocess
import tempfile
import unittest
from collections import Counter
from pathlib import Path
from types import SimpleNamespace
from zlib import crc32

import yaml

from infra.k8s.e53 import report
from infra.k8s.e53.chart import control

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
HELM = ROOT / "data/e5/bin/helm"
EXPECTED = json.loads((ROOT / "eval/resultados/e53.json").read_text())


def render(*args, ns="e53-test", invalid=False):
    command = [HELM if HELM.exists() else shutil.which("helm") or "helm",
               "template", "e53", HERE / "chart", "-n", ns, *args]
    proc = subprocess.run(command, capture_output=True, timeout=10)
    if invalid:
        if not proc.returncode:
            raise AssertionError(f"Se aceptaron valores incorrectos {args}")
        return proc.stderr.decode()
    if proc.returncode:
        raise AssertionError(proc.stderr.decode())
    return proc.stdout


def manifests(*args):
    return {entry["kind"]: entry for entry in yaml.safe_load_all(render(*args))}


class ChartTests(unittest.TestCase):
    def test_default_is_fixed_and_empty(self):
        docs = manifests()
        self.assertNotIn("ScaledObject", docs)
        self.assertEqual(docs["StatefulSet"]["spec"]["replicas"], 1)
        self.assertEqual(docs["Job"]["spec"]["template"]["spec"]["containers"][0]["args"], ["prepare", "3", "0"])

    def test_fixed_resources(self):
        spec = manifests("-f", HERE / "small.yaml", "--set", "replicas=2")["StatefulSet"]["spec"]
        self.assertEqual(spec["replicas"], 2)
        pod = spec["template"]["spec"]
        self.assertEqual(pod["containers"][0]["resources"], yaml.safe_load((HERE / "small.yaml").read_text())["resources"])
        self.assertEqual(pod["containers"][0]["env"][0]["valueFrom"]["fieldRef"]["fieldPath"], "metadata.name")
        self.assertEqual([i["name"] for i in pod["initContainers"]], ["check"])

    def test_keda(self):
        for count in (3, 6, 12, 24):
            with self.subTest(count=count):
                docs = manifests("--set", f"partitions={count},replicas=2,keda.enabled=true,keda.lagThreshold=75")
                spec = docs["StatefulSet"]["spec"]
                self.assertNotIn("replicas", spec)
                init = spec["template"]["spec"]["initContainers"]
                self.assertEqual([i["args"] for i in init], [["check", str(count), "0"]])
                so = docs["ScaledObject"]["spec"]
                self.assertEqual(so["scaleTargetRef"]["name"], docs["StatefulSet"]["metadata"]["name"])
                self.assertEqual((so["minReplicaCount"], so["maxReplicaCount"]), (2, count))
                self.assertEqual(so["triggers"], [{"type": "kafka", "metadata": {
                    "topic": control.TOPIC, "consumerGroup": control.GROUP, "lagThreshold": "75",
                    "offsetResetPolicy": "earliest", "allowIdleConsumers": "false",
                    "bootstrapServers": "redpanda.e53-test.svc.cluster.local:29092"}}])

    def test_invalid_profiles(self):
        self.assertIn("e53-", render(ns="default", invalid=True))
        for values in ("partitions=5", "replicas=0", "replicas=4", "keda.enabled=true,replicas=3",
                       "keda.pollingInterval=0", "keda.lagThreshold=0", "keda.enabled=true,smoke=true,replicas=2",
                       "keda.enabled=true,smoke=true,keda.lagThreshold=47", "resources.requests.memory=2049Mi",
                       "resources.requests.cpu=2001m", "resources.requests.memory=1G", "unknown=true"):
            with self.subTest(values=values):
                self.assertIn("Error", render("--set", values, invalid=True))

    def test_reproduce_smoke_manifests(self):
        for mode, ns, values, extra in [
            ("fixed", "e53-fija", "3,replicas=2,keda.enabled=false", ["-f", HERE / "small.yaml"]),
            ("keda", "e53-cola", "6,replicas=1,keda.enabled=true", []),
        ]:
            for name, digest in EXPECTED[mode]["sha256"].items():
                blob = render("--set", f"partitions={values},smoke=true", *extra, "-s", f"templates/{name}", ns=ns)
                self.assertEqual(hashlib.sha256(blob).hexdigest(), digest)


class ControlTests(unittest.TestCase):
    def test_balanced_and_unique(self):
        for size in (3, 6, 12, 24):
            events = list(control.records(size, 48))
            self.assertEqual(len({(h, e["RecordNumber"]) for h, e in events}), 48)
            self.assertTrue(all(host == e["Hostname"] for host, e in events))
            self.assertEqual(Counter(crc32(h.encode()) % size for h, _ in events),
                             Counter({p: 48 // size for p in range(size)}))

    def test_memory_must_match(self):
        meta = {key: SimpleNamespace(error=None, partitions=range(3)) for key in (control.TOPIC, control.MEMORY)}
        control.check(meta, 3)
        meta[control.MEMORY].partitions = range(6)
        with self.assertRaisesRegex(ValueError, control.MEMORY):
            control.check(meta, 3)
        with self.assertRaisesRegex(ValueError, control.TOPIC):
            control.check({}, 3)

    def test_bad_evidence(self):
        with tempfile.TemporaryDirectory() as tmp:
            log = Path(tmp) / "final.log"
            log.write_text("KEDA input lag 48.0\n")
            with self.assertRaises(ValueError):
                report.read_lag(log, "input", 0)
            log.write_text("KEDA output lag 0.0\n")
            with self.assertRaises(ValueError):
                report.read_lag(log, "input", 0)
            log.write_text("KEDA input lag 48.0\nKEDA input lag 0.0\n")
            self.assertEqual(report.read_lag(log, "input", 0), 0)


if __name__ == "__main__":
    unittest.main()
