"""Validación reproducible de la entrega E5.2d sin acceso al clúster."""
import hashlib
import json
import os
import unittest
from pathlib import Path

from infra.k8s.analysis_load import collect, markdown
from infra.k8s.matrix import LIMITS, transport_report
from infra.k8s.series import APT, BACKGROUND, ROOT
from infra.k8s.size import report
from infra.k8s.zenit.load.profiles import BASE, EXTRA


class PublishedMatrix(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = json.loads(Path("eval/resultados/e52d.json").read_text())
        cls.rows = cls.doc["runs"]

    def test_delivery(self):
        self.assertTrue(self.doc["complete"])
        self.assertEqual(markdown(self.doc), Path("docs/e5-2d-resultados.md").read_text())
        self.assertEqual(len({r["id"] for r in self.rows}), len(self.rows))
        self.assertEqual(len({r["calendar"]["manifest_sha256"] for r in self.rows}), 1)
        for row in self.rows:
            files = self.doc["manifests"][row["code"]]
            self.assertEqual(hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest(), row["code"])

    def test_emissions(self):
        valid = []
        for row in self.rows:
            with self.subTest(run=row["id"]):
                emit = row["emit"]
                self.assertEqual(emit["sends"], LIMITS[row["scenario"]])
                self.assertEqual(emit["sends"], row["readback"]["records"])
                self.assertEqual(emit["sends"], emit["ack"]["count"])
                self.assertEqual(emit["pending"], 0)
                delay = emit["send_delay"]
                passed = delay["p99_ms"] <= 250 and delay["max_ms"] <= 1000
                self.assertEqual(emit["timing_valid"], passed)
                self.assertEqual(row["status"], "verified" if passed else "invalid-timing")
                if passed:
                    valid.append(row["scenario"])
        self.assertCountEqual(valid, [*BASE, "double", "quad"])

    def test_scope_and_integrity(self):
        d1 = json.loads(Path("eval/resultados/e52c.json").read_text())["control"]["d1"]
        apt = next(r["sources"][APT] for r in self.rows if r["scenario"] == "apt" and r["status"] == "verified")
        bg = next(r["sources"][BACKGROUND] for r in self.rows if r["scenario"] == "background")
        self.assertCountEqual([r["scenario"] for r in self.rows if r.get("transport")], EXTRA)
        for row in self.rows:
            with self.subTest(run=row["id"]):
                if row.get("transport"):
                    self.assertNotIn("processed_eps", row["rates"])
                    self.assertNotIn("sources", row)
                    continue
                self.assertEqual(row["queues"]["final_lag"], 0)
                self.assertEqual(sum(s["raw"] for s in row["sources"].values()), row["emit"]["sends"])
                for source in row["sources"].values():
                    self.assertEqual(source["raw"], source["events"]["final"] + source["rejections"])
                    self.assertEqual(sum(source["reasons"].values()), source["rejections"])
                    for name in ("events", "alerts", "campaigns_v2"):
                        self.assertEqual(source[name]["before_final"], source[name]["final"])
                if row["scenario"] in ("apt", "h6", "h7"):
                    self.assertEqual(row["d1"], d1)
                    self.assertEqual(row["sources"][APT], apt)
                if row["scenario"] == "h6":
                    self.assertEqual(row["sources"][BACKGROUND], bg)
                    self.assertEqual(set(row["saturation"]), {f"detector-{i}/{i}" for i in range(6)})

    @unittest.skipUnless(os.getenv("ZENIT_CHECK_D02") == "1", "Requiere los registros locales de d02")
    def test_local_reconstruction(self):
        self.assertEqual(collect("d02"), self.doc)
        for row in self.rows:
            path = ROOT / row["id"]
            regenerate = transport_report if row.get("transport") else report
            with self.subTest(run=row["id"]):
                self.assertEqual(regenerate(path), json.loads((path / "report.json").read_text()))
