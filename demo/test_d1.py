"""Controles negativos de D1. No requieren Docker ni capturas."""
import json
import unittest

from demo.clocks import audit
from demo.presentation import build_view, FALSE_POSITIVE, render
from demo.report import EXPECTED, compare, validate_counts


class ReplayTests(unittest.TestCase):
    def test_out_of_order(self):
        rows = [json.dumps({"UtcTime": f"2020-05-02 02:58:0{n}.000"}) for n in (2, 1, 3)]
        result = audit(rows)
        self.assertEqual((result["backward"], result["max_backward_ms"]), (1, 1000))

    def test_incomplete_or_duplicate(self):
        topics = {"raw.host.windows": 196081, "norm.events": 194829,
                  "dlq.normalize": 1252, "dlq.detect": 0, "det.alerts": 5,
                  "det.campaigns": 4, "det.p1_flujo": 1, "det.p2_flujo": 2, "det.p3_flujo": 3}
        validate_counts(topics, 194829, 194829, 5)
        for key in topics:
            with self.subTest(topic=key), self.assertRaises(RuntimeError):
                validate_counts(topics | {key: 0 if topics[key] else 1}, 194829, 194829, 5)

    def test_oracle_and_detection_are_distinct(self):
        rows = [dict(id=k, pattern=p, hosts=h, confidence=c, start_ms=15, end_ms=30)
                for k, (p, h, c) in EXPECTED.items()]
        other = [r | {"start_ms": 10} for r in reversed(rows)]
        self.assertTrue(all(d["start_delta_ms"] == 5 for d in compare(rows, other)))
        with self.assertRaises(RuntimeError):
            compare(rows, other[:-1])
        with self.assertRaises(RuntimeError):
            compare(rows, other + [other[0]])
        with self.assertRaises(RuntimeError):
            compare(rows[1:] + [rows[-1]], other)

    def test_false_positive_does_not_invalidate_lateral_movement(self):
        rows = [dict(id=k, pattern=p, hosts=h, confidence=c, start_ms=15, end_ms=30,
                     stages=[], evidence=["private"], raw="sensitive")
                for k, (p, h, c) in EXPECTED.items()]
        incidents = [dict(incident_id=k, score=1, rank=1, coverage=1, factors=[], missing=[])
                     for k in EXPECTED]
        view = build_view(rows, [], incidents)
        self.assertFalse(view["execution_enabled"])
        excluded = [c["id"] for c in view["campaigns"] if c["exclude_from_automatic_response"]]
        self.assertEqual(excluded, [FALSE_POSITIVE])
        self.assertNotIn("sensitive", json.dumps(view))
        self.assertNotIn("private", render(view))
        self.assertIn("Falso positivo M", render(view))

    def test_comparison_rejects_modified_view(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from demo.compare_d1 import compare_runs

        with TemporaryDirectory() as root:
            a, b = Path(root) / "a", Path(root) / "b"
            for directory in (a, b):
                directory.mkdir()
                (directory / "result.json").write_text('{"sha256":"abc","status":"verified"}')
                for file in ("analysis_versions", "campaigns", "oracle", "differences", "routes",
                             "incidents", "view", "clock", "metrics"):
                    (directory / f"{file}.json").write_text("{}")
            self.assertEqual(compare_runs(a, b), "abc")
            with self.assertRaises(ValueError):
                compare_runs(a, a)
            (b / "view.json").write_text('{"execution_enabled":true}')
            with self.assertRaisesRegex(ValueError, "view.json"):
                compare_runs(a, b)
