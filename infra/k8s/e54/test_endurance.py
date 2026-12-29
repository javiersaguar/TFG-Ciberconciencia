"""Casos de control sin Docker, bus ni acceso al clúster."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from infra.k8s.e53.compare.manifest import pinned
from infra.k8s.e54 import run, results
from infra.k8s.e54.check import check
from infra.k8s.e54.profiles import APT, BACKGROUND, PROFILES, duration, schedule
from infra.k8s.e54.results import RAW, ramp, recovery, report


def row(t, n, offset=0):
    lag, offsets = dict.fromkeys(RAW, 0), dict.fromkeys(RAW, 0)
    lag[RAW[0]], offsets[RAW[0]] = n, offset
    return dict(ms=t * 1000, lag=lag, offsets=offsets, sending=True, start=0)


class Tests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)

    def test_virtual(self):
        self.assertEqual(check()["records"], 3600)
        self.assertEqual([duration(p) for p in PROFILES], [3600, 960, 3180, 3600, 3600, 3600, 3600])

    def test_boundaries(self):
        for p, boundaries in (("ramp", [(240, 240), (720, 480), (1680, 720)]),
                              ("spike", [(900, 900), (1380, 960)])):
            f = schedule(p)
            for s, t in boundaries:
                self.assertEqual(f(s * 10**6, 1), t * 10**9)
                self.assertLess(f(s * 10**6 - 1, 1), f(s * 10**6, 1))
                self.assertGreater(f(s * 10**6 + 1, 1), f(s * 10**6, 1))
            for bad in (-1, 3600000001):
                with self.assertRaises(ValueError):
                    f(bad, 1)

    def test_manifests(self):
        for p in PROFILES:
            setup, workers = run.manifests(p)
            for d in setup:
                if d["kind"] in ("Job", "Deployment"):
                    s = d["spec"]["template"]["spec"]
                    self.assertEqual(s["nodeSelector"]["kubernetes.io/hostname"], "zenit-e54-worker")
                    if d["kind"] == "Job":
                        args = s["containers"][0]["args"]
                        self.assertTrue(d["spec"]["suspend"])
                        self.assertEqual(args[0], "ensayo.worker")
                        if args[1] in ("emitir", "comprobar"):
                            self.assertEqual(args[2], p)
                if d["metadata"]["name"] == "ensayo":
                    for file in ("profiles.py", "worker.py"):
                        compile(d["data"][file], file, "exec")
            s = next(d for d in workers if d["kind"] == "StatefulSet")["spec"]["template"]["spec"]
            self.assertEqual(s["topologySpreadConstraints"][0]["maxSkew"], 1)
            self.assertEqual(s["tolerations"][0]["value"], "detector")

    def test_plan_never_runs(self):
        with patch.object(run, "command", return_value="") as cmd, patch.object(run, "k") as k:
            run.prepare(self.folder / "plan", "node", False)
            k.assert_not_called()
            self.assertTrue(all(c.args[0] == "git" for c in cmd.call_args_list))
            with self.assertRaises(FileExistsError):
                run.prepare(self.folder / "plan", "node", False)

    def test_explicit_run(self):
        with patch("sys.argv", ["run", "run", "bus", "x"]), patch.object(run, "execute") as execute:
            with self.assertRaises(SystemExit), patch("sys.stderr"):
                run.main()
            execute.assert_not_called()

    def test_wrong_cluster(self):
        with patch.object(run, "command", return_value=json.dumps([dict(Config=dict(Labels={}))])):
            with self.assertRaises(ValueError):
                run.worker_id()

    def test_namespace_guard(self):
        with patch.object(run, "guard", side_effect=ValueError), patch.object(run, "k") as k:
            with self.assertRaises(ValueError):
                run.interrupt("detector", "different", 0, {}, self.folder)
            k.assert_not_called()

    def test_resume_on_error(self):
        pods = {"servicio": [{"spec": {"nodeName": run.NODES[2]}}]}
        with (patch.object(run, "worker_id", return_value="test"), patch.object(run, "guard"),
              patch.object(run, "get", return_value={"items": []}),
              patch.object(run, "now", return_value=901000), patch.object(run, "command") as cmd,
              patch.object(run.time, "sleep", side_effect=KeyboardInterrupt)):
            with self.assertRaises(KeyboardInterrupt):
                run.interrupt("node", "uid", 0, pods, self.folder)
            self.assertEqual([c.args for c in cmd.call_args_list],
                             [("docker", "pause", "test"), ("docker", "unpause", "test")])

    def test_late_fault(self):
        with (patch.object(run, "worker_id", return_value="test"), patch.object(run, "guard"),
              patch.object(run, "get", return_value={"items": []}), patch.object(run, "command") as cmd,
              patch.object(run, "now", return_value=916000)):
            with self.assertRaises(ValueError):
                run.interrupt("node", "uid", 0, {"servicio": [{"spec": {"nodeName": run.NODES[2]}}]}, self.folder)
            cmd.assert_not_called()

    def test_recovery(self):
        rows = [row(t, 10, t) for t in (5, 10, 15, 20)]
        nodes = [dict(ms=r["ms"], healthy=True) for r in rows]
        self.assertEqual(recovery(rows, nodes, 0, 10000), 20)
        for changes in (dict(gap="sin bus"), dict(sending=False), dict(offsets=rows[2]["offsets"]),
                        dict(lag=row(10, 2001)["lag"])):
            self.assertIsNone(recovery([rows[0], rows[1] | changes, *rows[2:]], nodes, 0, 0))
        nodes[2]["healthy"] = False
        self.assertIsNone(recovery(rows, nodes, 0, 0))

    def test_ramp(self):
        rows = [row(t, t) for t in range(0, 240, 5)]
        self.assertTrue(ramp(rows, 0)[0]["sustained_growth"])
        rows[20] = row(100, 0)
        self.assertFalse(ramp(rows, 0)[0]["sustained_growth"])
        rows[20]["gap"] = "sin bus"
        self.assertIsNone(ramp(rows, 0)[0]["sustained_growth"])

    def fixture(self, p):
        f = self.folder / p
        f.mkdir()
        counts = {APT: 196081}
        if p != "control":
            counts[BACKGROUND] = 5255470
        total = sum(counts.values())
        ref = json.loads(pinned("v4/referencia.json"))
        del ref["reglas"], ref["secuencias"]
        data = {k: dict(registros=v, eventos=v, rechazos={}) for k, v in counts.items()}
        data[APT].update(eventos=196066, rechazos={"expected": 15}, alerts_v4=dict(n=2123, p50=1, p95=2, p99=3))
        sent = dict(logical_sha256=results.SOLO if p == "control" else results.MIX,
                    scheduled_ns=3600 * 10**9, counts=counts, sends=total, pending=0, ack=dict(count=total),
                    timing_valid=True, partitions={"0": total}, send_delay=dict(count=total, p99_ms=250, max_ms=1000))
        run.dump(f / "audit.json", dict(perfil=p, envio=sent, datos=data, inicio_ms=0, enviado_ms=3600000,
                                        guardado_ms=3600500, apt29=ref, readback=["0"*64]*6))
        run.dump(f / "plan.json", dict(profile=p, live=True, stages=PROFILES[p], configuration={}))
        run.dump(f / "members.json", [[0, 1], [2, 3], [4, 5]])
        run.dump(f / "hpa.json", dict(spec=dict(minReplicas=3, maxReplicas=6, scaleTargetRef=dict(name="servicio"),
                                                metrics=[dict(external=dict(target=dict(averageValue="2k")))])))
        rows = [row(t, 0, t * total // 3600) for t in range(0, 3600, 5)]
        rows.append(row(3601, 0, total) | dict(drained=True, sending=False))
        (f / "lag.jsonl").write_text("\n".join(map(json.dumps, rows)))
        (f / "node.jsonl").write_text("\n".join(json.dumps(dict(ms=r["ms"], memory=1337, healthy=True))
                                                for r in rows))
        return f

    def test_control_and_limits(self):
        f, c = self.fixture("steady"), self.fixture("control")
        self.assertTrue(report(f, c)["control_match"])
        self.assertTrue(report(f)["timing_valid"])
        self.assertIsNone(report(f)["control_match"])
        audit = results.read(f, "audit")
        audit["envio"]["send_delay"]["p99_ms"] += 1
        run.dump(f / "audit.json", audit)
        self.assertFalse(report(f)["timing_valid"])

    def test_incomplete(self):
        f = self.fixture("steady")
        for field in ("datos", "envio", "apt29"):
            audit = results.read(f, "audit")
            original = json.dumps(audit)
            if field == "datos":
                audit[field][APT]["eventos"] -= 1
            if field == "envio":
                audit[field]["logical_sha256"] = results.SOLO
            if field == "apt29":
                audit[field]["campanas"] -= 1
            run.dump(f / "audit.json", audit)
            with self.assertRaises(ValueError):
                report(f)
            (f / "audit.json").write_text(original)
        (f / "lag.jsonl").write_text(json.dumps(row(3601, 1) | dict(drained=True, sending=False)))
        with self.assertRaises(ValueError):
            report(f)

    def test_receipt(self):
        f = self.fixture("node")
        fault = dict(type="node", ms=900000, resumed=960000, restored=970000)
        run.dump(f / "fault.json", fault)
        self.assertEqual(report(f)["recovered_s"], 80)
        for changes in (dict(type="bus"), dict(resumed=930000), dict(ms=870000), dict(restored=910000)):
            run.dump(f / "fault.json", fault | changes)
            with self.assertRaises(ValueError):
                report(f)

    def test_pod_replaced(self):
        for profile in ("detector", "bus"):
            f = self.fixture(profile)
            fault = dict(type=profile, ms=901000, restored=910000, uid="old", replacement="new")
            run.dump(f / "fault.json", fault)
            self.assertEqual(report(f)["recovered_s"], 19)
            run.dump(f / "fault.json", fault | dict(replacement="old"))
            with self.assertRaises(ValueError):
                report(f)
