"""Pruebas de la política y de la sonda sin acceder a Kubernetes."""
import hashlib
import json
import unittest
import tempfile
from collections import Counter
from pathlib import Path
from zlib import crc32

from infra.k8s.e53 import calibrate, cycle, probe
from infra.k8s.e53.chart import control
from infra.k8s.e53.test_scale import HERE, ROOT, manifests, render

PROFILE = HERE / "policy.yaml"


class PolicyTests(unittest.TestCase):
    def test_calibration(self):
        result = calibrate.calibrate()
        self.assertEqual(result["per_reader"], 2000)
        self.assertEqual(result["peak_by_partition"], [520, 2374, 1992])
        self.assertEqual(result["above_individual_only"], 1)
        self.assertEqual(result["above_aggregate"], {100: 38, 1000: 1, 2000: 0, 3000: 0})

    def test_incomplete_calibration(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "missing.csv"
            path.write_text("\n".join(calibrate.SAMPLES.read_text().splitlines()[:-1]))
            with self.assertRaisesRegex(ValueError, "incompleta"):
                calibrate.calibrate(path)
            with self.assertRaisesRegex(ValueError, "captura"):
                calibrate.extract(path)

    def test_candidate_budget(self):
        for partitions in (6, 12, 24):
            with self.subTest(partitions=partitions):
                docs = manifests("-f", PROFILE, "--set", f"partitions={partitions}")
                spec = docs["ScaledObject"]["spec"]
                self.assertEqual((spec["minReplicaCount"], spec["maxReplicaCount"]), (3, 6))
                self.assertEqual(spec["triggers"][0]["metadata"]["lagThreshold"], "2000")
                behavior = spec["advanced"]["horizontalPodAutoscalerConfig"]["behavior"]
                for key, window, period in (("scaleUp", 0, 15), ("scaleDown", 30, 30)):
                    self.assertEqual(behavior[key]["stabilizationWindowSeconds"], window)
                    self.assertEqual(behavior[key]["policies"], [{"type": "Pods", "value": 1, "periodSeconds": period}])
                pod = docs["StatefulSet"]["spec"]["template"]["spec"]
                self.assertEqual(pod["containers"][0]["resources"]["limits"], {"cpu": "2", "memory": "2Gi"})

    def test_reject_invalid_limits(self):
        for args in ("partitions=3", "replicas=6", "keda.maxReplicas=7", "keda.maxReplicas=0",
                     "keda.downWindow=-1", "keda.downWindow=3601"):
            with self.subTest(args=args):
                self.assertIn("Error", render("-f", PROFILE, "--set", args, invalid=True))

    def test_manifest_hashes(self):
        expected = json.loads((ROOT / "eval/resultados/e53c.json").read_text())
        for name, sha in expected["sha256"].items():
            data = render("-f", PROFILE, "--set", "replicas=1", "-s", f"templates/{name}", ns="e53-ciclo")
            self.assertEqual(hashlib.sha256(data).hexdigest(), sha)


class ProbeTests(unittest.TestCase):
    def test_batches(self):
        batches = list(probe.batches(list(control.records(6, 6))))
        self.assertEqual(list(map(len, batches)), [6, 3000, 6, 6])
        self.assertEqual([e["RecordNumber"] for batch in batches for _, e in batch], list(range(1, 3019)))
        for batch in batches:
            self.assertEqual(Counter(crc32(h.encode()) % 6 for h, _ in batch),
                             Counter({p: len(batch) // 6 for p in range(6)}))
        for index in range(6):
            steps = [b[index] for b in (batches[0], batches[1], batches[3])]
            self.assertEqual(len(set(h for h, _ in steps)), 1)
            self.assertEqual([e["EventID"] for _, e in steps], [11, 1, 23])

    def test_require_both_changes_from_same_hpa(self):
        def event(time, n):
            return {"firstTimestamp": time, "count": 1, "reason": "SuccessfulRescale",
                    "involvedObject": {"uid": "abc"}, "message": f"New size: {n}; reason: example",
                    "reportingComponent": "horizontal-pod-autoscaler"}
        up, down = event(1, 2), event(2, 1)
        self.assertEqual(cycle.changes([down, up], "abc"), [2, 1])
        for bad in ([up], [up, {**down, "count": 2}], [event(1, 1), event(2, 2)],
                    [up, {**down, "involvedObject": {"uid": "xyz"}}]):
            with self.assertRaises(ValueError):
                cycle.changes(bad, "abc")

    def test_reject_different_target(self):
        spec = {"scaleTargetRef": {"apiVersion": "apps/v1", "kind": "StatefulSet", "name": "servicio"},
                "minReplicas": 1, "maxReplicas": 6, "metrics": [{"external": {
                    "metric": {"name": cycle.METRIC}, "target": {"type": "AverageValue", "averageValue": "100"}}}]}
        with self.assertRaisesRegex(ValueError, "Objetivo"):
            cycle.check_hpa({"spec": spec}, 1)
