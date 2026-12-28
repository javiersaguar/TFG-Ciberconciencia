"""Contratos E5.2d sin clúster ni telemetría privada."""
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from infra.k8s import series
from infra.k8s.analysis_load import markdown
from infra.k8s.matrix import limits, resources
from infra.k8s.zenit.load.profiles import BASE, MATRIX


class Matrix(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_calendar(self):
        self.assertEqual(BASE.count("h6"), 3)
        self.assertEqual(MATRIX["adjust"].seconds, 300)
        self.assertEqual(MATRIX["copies"].hosts, 50)
        self.assertEqual({p.hour for p in MATRIX.values()}, {6, 7})
        self.assertEqual(MATRIX["double"]._replace(speed=1), MATRIX["h6"])
        self.assertEqual(MATRIX["quad"]._replace(speed=1), MATRIX["h6"])

    def test_deadlines(self):
        pilot = {"status": "verified", "scenario": "adjust", "rates": {"processed_eps": 500},
                 "storage": {key: {"bytes_per_input": 1000} for key in ("redpanda", "warehouse")}}
        (self.root / "report.json").write_text(json.dumps(pilot))
        sizes = limits("h6", self.root, 300*2**20)
        self.assertGreater(sizes["load"]["deadline"], 3600 + sizes["load"]["drain"])
        self.assertGreater(sizes["load"]["drain"], 2*5451551/500)
        with self.assertRaises(ValueError):
            limits("h6", self.root, 10*2**20)
        pilot["status"] = "invalid-timing"
        (self.root / "report.json").write_text(json.dumps(pilot))
        with self.assertRaises(ValueError):
            limits("h6", self.root, 300*2**20)

    def test_cgroup(self):
        path = self.root / "node.tsv"
        path.write_text("0 10 5 4\n2 4000010 7 3\n3 5000010 6 5\n")
        stats = resources(path)
        self.assertEqual(stats["cores_peak"], 2)
        self.assertEqual(stats["cores_mean"], 1.667)
        self.assertEqual(stats["memory_peak_bytes"], 7)
        path.write_text("0 5 5 4\n1 2 7 3\n")
        with self.assertRaises(ValueError):
            resources(path)

    def test_transport_chart(self):
        chart = subprocess.check_output(["helm", "template", "zenit", "infra/k8s/zenit",
                                         "-f", "infra/k8s/values-load.yaml", "--set", "load.transport=true",
                                         "--set", "load.scenario=quad"], text=True)
        self.assertEqual(chart.count("kind: Deployment"), 2)
        self.assertEqual(chart.count("kind: Job"), 2)
        self.assertIn('["tasks.worker","transport","quad"]', chart)

    def test_no_cancellation_between_sources(self):
        a = {"scenario": "h6", "emit": {"sends": 1}, "readback": {"records": 1},
             "queues": {"final_lag": 0}, "calendar": {"manifest_sha256": "test"},
             "d1": {"hash": "same"}, "sources": {series.APT: 1, series.BACKGROUND: 2}}
        series.check(a, [a], "h6", False)
        with self.assertRaisesRegex(ValueError, "evidencias"):
            series.check(dict(a, sources={series.APT: 2, series.BACKGROUND: 1}), [a], "h6", False)
        with self.assertRaisesRegex(ValueError, "fondo"):
            series.check(dict(a, sources={series.APT: 1, series.BACKGROUND: 1}), [a], "h6", False)

    def test_retired_run_uses_fresh_namespace(self):
        failed = self.root / "test-adjust"
        failed.mkdir()
        (failed / "incomplete.log").write_text("interrupción")
        with patch.object(series, "ROOT", self.root), patch.object(series, "command") as command:
            with self.assertRaisesRegex(ValueError, "Intento incompleto"):
                series.matrix("test")
            command.assert_not_called()
            (failed / "retired").write_text("pausa explícita")
            command.side_effect = RuntimeError("solo simulación")
            with self.assertRaisesRegex(RuntimeError, "simulación"):
                series.matrix("test")
            command.assert_called_once_with("run", "adjust", "test-adjust-fresh", "test-adjust-fresh")

    def test_volume_measurement(self):
        script = r"""
        set -euo pipefail
        source infra/k8s/load-run.sh
        run=$1
        k() {
          if [[ $* == *du\ -sk* ]]; then
            echo "du: cannot access '/var/lib/clickhouse/store/part': $reason" >&2
            printf '1250\t/var/lib/clickhouse\n'
            return 1
          fi
          echo "$catalog"
        }
        sleep() { :; }
        reason="No such file or directory"
        catalog=1600
        test "$(volume_kib warehouse /var/lib/clickhouse)" = 1600
        catalog=900
        test "$(volume_kib warehouse /var/lib/clickhouse)" = 1250
        reason="Permission denied"
        if volume_kib warehouse /var/lib/clickhouse; then exit 1; fi
        """
        subprocess.run(["bash", "-c", script, "test", str(self.root)], check=True, capture_output=True)

    def test_gate_and_resume(self):
        calls = []

        def run(action, *args):
            if action == "park":
                (self.root / args[0] / "parked").touch()
                return
            name, run_id, _ = args
            calls.append((action, name))
            path = self.root / run_id
            path.mkdir()
            series.save(path / "report.json", {
                "scenario": name, "status": "verified", "transport": action == "transport",
                "emit": {"sends": 1, "timing_valid": True}, "readback": {"records": 1},
                "queues": {"final_lag": 0}, "saturation": ["detector-0"] if name == "h6" else [],
                "calendar": {"manifest_sha256": "test"}, "d1": {"verified": True},
                "sources": {series.APT: 1, series.BACKGROUND: 1}})

        with patch.object(series, "ROOT", self.root), patch.object(series, "command", run), \
                patch("infra.k8s.analysis_load.export"):
            series.matrix("test")
            series.matrix("test")
        self.assertEqual(calls, [("run", name) for name in BASE] +
                         [("transport", name) for name in ("double", "quad", "copies")])
        self.assertIn("provisionales", markdown({"runs": [], "complete": False}))


if __name__ == "__main__":
    unittest.main()
