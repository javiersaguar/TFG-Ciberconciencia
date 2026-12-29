"""Pruebas locales. Desde la raíz, python3 -m unittest discover -s infra/k8s/e53/compare."""
import hashlib
import json
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
from zlib import crc32

from eval.load.emit import Broker
import results

from manifest import NS, PARTITIONS, generate
from results import paired, queues, resources
from run import schedule


class MatrixTests(unittest.TestCase):
    def test_orders(self):
        for n in PARTITIONS:
            rows = schedule("matrix", n)
            self.assertEqual(len(rows), 7)
            self.assertEqual(rows[0], ("reference", 0, "fixed"))
            for pair in range(1, 4):
                self.assertEqual({("short", pair, "fixed"), ("short", pair, "keda")},
                                 set(rows[2*pair-1:2*pair+1]))
            self.assertNotEqual(rows[1][-1], rows[3][-1])
        self.assertNotEqual(schedule("matrix", 6)[1][-1], schedule("matrix", 12)[1][-1])

    def test_common_budget_and_topics(self):
        for n in PARTITIONS:
            for mode in ("fixed", "keda"):
                with self.subTest(n=n, mode=mode):
                    setup, workers = generate("short", mode, n)
                    base = {(d["kind"], d["metadata"]["name"]): d for d in setup}
                    self.assertIn(f'TOPICS["raw.host.windows"] = {n}', base["ConfigMap", "tasks"]["data"]["common.py"])
                    args = base["Deployment", "redpanda"]["spec"]["template"]["spec"]["containers"][0]["args"]
                    self.assertIn(f"--advertise-kafka-addr=PLAINTEXT://redpanda.{NS}.svc.cluster.local:29092", args)
                    self.assertIn(("Deployment", "flink-jobmanager"), base)
                    self.assertNotIn(("StatefulSet", "servicio"), base)
                    self.assertTrue(all(d["spec"]["suspend"] for d in setup if d["kind"] == "Job"))
                    docs = {d["kind"]: d["spec"] for d in workers}
                    spec = docs["StatefulSet"]
                    pod = spec["template"]["spec"]
                    self.assertEqual(pod["containers"][0]["resources"]["limits"], {"cpu": "2", "memory": "2Gi"})
                    self.assertEqual(pod["initContainers"][0]["args"], ["check", str(n), "0"])
                    if mode == "fixed":
                        self.assertEqual(spec["replicas"], 6)
                        self.assertNotIn("ScaledObject", docs)
                    else:
                        self.assertNotIn("replicas", spec)
                        self.assertEqual(docs["ScaledObject"]["maxReplicaCount"], 6)
                        self.assertEqual(docs["ScaledObject"]["minReplicaCount"], 3)

    def test_pilot_without_flink(self):
        base, _ = generate("pilot", "fixed", 6)
        self.assertFalse(any("flink" in d["metadata"]["name"] for d in base))
        with self.assertRaises(ValueError):
            generate("reference", "keda", 6)
        with self.assertRaises(ValueError):
            generate("short", "fixed", 3)


class SenderTests(unittest.TestCase):
    def test_partition_routing(self):
        for size in (3, 6, 12, 24):
            broker = Broker.__new__(Broker)
            broker.expected = [hashlib.sha256() for _ in range(size)]
            broker.topic = "raw.host.windows"
            broker.producer = Mock()
            assigned = set()
            for i in range(250):
                event = SimpleNamespace(key=f"pc-{i}".encode(), ordinal=i, stamp_ms=1,
                                        body=b"{}", dataset="test", source="test")
                broker.send(event)
                slot = broker.producer.produce.call_args.kwargs["partition"]
                self.assertEqual(slot, crc32(event.key) % size)
                assigned.add(slot)
            self.assertEqual(assigned, set(range(size)))


class MetricsTests(unittest.TestCase):
    def test_saved_pair(self):
        base = Path(__file__).resolve().parents[4] / "eval/resultados/e53d"
        report = results.compare(base)
        self.assertEqual(report, json.loads((base / "comparison.json").read_text()))
        self.assertEqual(report["count"], 14165)
        self.assertIsNone(report["median_delta"])
        self.assertEqual(report["sent_by_partition"].count(0), 1)
        self.assertIsNone(report["pairs"][0]["keda"]["alert_p99_ms"])

    def test_matrix_requires_all_series_on_same_machine(self):
        def row(n):
            return dict(partitions=n, kind="matrix", environment="lab", count=10, schedule="abc", apt29={})
        with patch.object(results, "compare", side_effect=row):
            self.assertEqual([x["partitions"] for x in results.matrix([24, 6, 12])], [6, 12, 24])
            with self.assertRaises(ValueError):
                results.matrix([6, 6, 24])
        with patch.object(results, "compare", side_effect=[row(6), row(12), dict(row(24), environment="other")]):
            with self.assertRaises(ValueError):
                results.matrix([6, 12, 24])


    def test_per_partition(self):
        samples = [{"s": 5*i, "colas": {f"raw.host.windows/{p}": v for p, v in enumerate(row)}}
                   for i, row in enumerate(((0, 0), (2100, 2), (2200, 3), (0, 0)))]
        result = queues(samples, 2)
        self.assertEqual(result["over_target_s"], [5, 0])
        self.assertEqual(result["peak_total"], 2203)
        with self.assertRaises(ValueError):
            queues(samples[:-1], 2)
        with self.assertRaises(ValueError):
            queues(samples, 3)

    def test_partial_time_intervals(self):
        rows = [dict(ms=i*5000, cpu_us=i*10_000_000, memory=2**30, ready=r, desired=r)
                for i, r in enumerate((3, 5, 6))]
        usage = resources(rows, 2000, 7000, "keda")
        self.assertEqual(usage["cpu_s"], 10)
        self.assertEqual(usage["reader_s"], 19)
        with self.assertRaises(ValueError):
            resources(rows, 2000, 7000, "fixed")
        with self.assertRaises(ValueError):
            resources(rows, 3000, 12000, "keda")

    def test_no_false_pair(self):
        fixed = dict(mode="fixed", valid=True, profile="short", partitions=6, schedule="a", count=10,
                     sent_ns=1, readback=["hash"], sent_by_partition=[10], apt29={}, counts={}, identities={},
                     throughput=3, drain_ms=0, queues=dict(peak_total=0, peak_partition=0, by_partition=[0], over_target_s=[0]),
                     resources=dict(cpu_s=12, reader_s=6, memory_peak_gib=1), alert_ms={}, changes=[])
        auto = dict(fixed, mode="keda", throughput=4)
        self.assertEqual(paired(fixed, auto)["delta"]["throughput"], 1)
        for key in ("valid", "schedule", "sent_ns", "partitions", "readback", "identities", "apt29", "counts"):
            with self.subTest(key=key), self.assertRaises(ValueError):
                paired(fixed, {**auto, key: None})
