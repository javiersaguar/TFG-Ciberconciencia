"""Pruebas de los contratos de E5.2c, sin clúster ni datos privados."""
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock

from infra.k8s.size import queues, size, sustained
from infra.k8s.zenit.load.contract import (APT, BACKGROUND, SOURCES, Ledger, drained,
                                            route, trace, union)
from pipeline.normalize.registry import normalize


def headers(dataset):
    return {"source": SOURCES[dataset], "dataset_id": dataset, "line_no": "12"}


class Contracts(unittest.TestCase):
    def test_explicit_origin(self):
        for dataset in SOURCES:
            for source in ("other", SOURCES[BACKGROUND if dataset == APT else APT]):
                with self.assertRaisesRegex(ValueError, "incompatibles"):
                    route({}, dict(headers(dataset), source=source))

    def test_comiset(self):
        src = {"host_name": "example", "record_number": 47, "event_id": 10,
               "event_original_time": "2022-07-06T06:00:00Z", "log_name": "Microsoft-Windows-Sysmon/Operational"}
        doc = route({"_id": "test", "_source": src}, headers(BACKGROUND))
        self.assertEqual(doc["tfg"]["source_uid"], "test")
        self.assertEqual(doc["tfg"]["record_number"], 47)
        self.assertEqual(doc["unmapped"]["comiset_source"], src)
        self.assertEqual(doc["tfg"]["dataset_id"], BACKGROUND)

    def test_apt_bytes(self):
        raw = {"Hostname": "demo", "EventID": 10, "Channel": "Microsoft-Windows-Sysmon/Operational",
               "TimeCreated": "2020-05-01T04:05:06.078Z"}
        expected = normalize(dict(raw), dataset_id=APT, ordinal="12")
        actual = route(dict(raw), headers(APT))
        self.assertEqual(json.dumps(actual, ensure_ascii=False), json.dumps(expected, ensure_ascii=False))
        self.assertEqual(actual["tfg"]["record_number"], 12)

    def test_duplicate_header(self):
        msg = Mock()
        msg.headers.return_value = [("line_no", b"4"), ("line_no", b"5")]
        with self.assertRaisesRegex(ValueError, "Traza"):
            trace(msg)

    def test_silence_and_barrier(self):
        for _ in range(60):
            self.assertFalse(drained({0: 0}, None))
        self.assertFalse(drained({0: 1, 1: 0}, {0: 1, 1: 2}))
        self.assertTrue(drained({0: 1, 1: 2}, {0: 1, 1: 2}))
        self.assertTrue(drained({0: 0}, {0: 0}))
        with self.assertRaises(ValueError):
            drained({0: 3}, {0: 2})

    def test_cancellation(self):
        a, b, both = Ledger(), Ledger(), Ledger()
        a.add(APT, b"1")
        b.add(BACKGROUND, b"1")
        both.add(APT, b"1")
        both.add(BACKGROUND, b"1")
        self.assertEqual(union(a.report(), b.report()), both.report())
        self.assertNotEqual(union(a.report(), a.report()), both.report())
        c = Ledger()
        c.add(APT, b"2")
        self.assertNotEqual(union(c.report(), b.report()), both.report())

    def test_silence_measured_before_end(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "samples.log"
            rows = [{"seconds": t, "started": True, "sent": t >= 15, "offsets": {"normalize/0": [8, 8]}}
                    for t in range(0, 25, 5)]
            path.write_text("\n".join(map(json.dumps, rows)))
            self.assertEqual(queues(path)["silent_tail_sampled_s"], 10)
            self.assertEqual(queues(path)["drain_sampled_s"], 5)

    def test_limits(self):
        self.assertEqual(sustained(list(range(1, 38))), 1)
        self.assertEqual(sustained(list(range(37))), 0)
        self.assertEqual(sustained([5]*37), 0)
        with self.assertRaises(ValueError):
            size("pilot", None, 1000)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "samples.log"
            def tick(t, pos):
                return json.dumps({"seconds": t, "started": True, "sent": True, "offsets": {"detector-0/0": [pos, 2]}}) + "\n"
            path.write_text(tick(0, 0) + tick(5, 2))
            self.assertEqual(queues(path)["partitions"]["detector-0/0"]["peak"], 2)
            self.assertEqual(queues(path)["peak_by_stage"]["detector"], 2)
            for stamp, pos in [(10, 2), (5, 1), (5, 3)]:
                path.write_text(tick(0, 0) + tick(stamp, pos))
                with self.assertRaises(ValueError):
                    queues(path)


class Chart(unittest.TestCase):
    def test_isolation(self):
        def render(*args):
            return subprocess.check_output(["helm", "template", "zenit", "infra/k8s/zenit", *args], text=True)
        batch = render()
        self.assertIn("kind: CronJob", batch)
        self.assertIn("--idle-exit", batch)
        self.assertNotIn("/zenit-input", batch)
        self.assertNotIn("tasks.worker", batch)
        load = render("-f", "infra/k8s/values-load.yaml")
        self.assertNotIn("kind: CronJob", load)
        self.assertNotIn("--idle-exit", load)
        self.assertEqual(load.count("kind: Deployment"), 4)
        self.assertIn("parallelism: 6", load)
        mounts = [r for r in load.split("\n---\n") if "hostPath:" in r]
        self.assertEqual(len(mounts), 1)
        self.assertIn("name: emit\n", mounts[0])
        self.assertIn("mountPath: /windows, readOnly: true", mounts[0])


if __name__ == "__main__":
    unittest.main()
