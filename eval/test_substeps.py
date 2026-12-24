"""Regresiones de F7 que no requieren ni base de datos ni capturas."""
import csv
import json
from types import SimpleNamespace

import pytest

from eval.apt29_reference import inventory, matches, usable
from eval.review import agreement, blind, classify, compare, prepare, read_answers
from eval.substeps import OUT, capture_coverage, trace_step


class Attack:
    def resolver(self, tid):
        return SimpleNamespace(estado="obsoleta" if tid == "T0000" else "vigente", vigente=tid)

    def padre(self, tid):
        return tid.split(".")[0]

    def tacticas_de(self, tid):
        return ["TA1", "TA2"]


def test_inventory():
    rows = inventory()
    assert sum(r["level"] == "omitido" for r in rows) == 6
    assert {r["step"].split(".")[0] for r in rows if r["level"] == "omitido"} == {"19"}
    assert not usable({"level": "directo", "ids": "19+20+21"}, [{"eid": 19}, {"eid": 20}])
    fields = {"base:Image": "test.exe", "has:Text": "abc|xyz"}
    assert matches({"Image": r"C:\Test.exe", "Text": "XYZ abc"}, fields)
    assert not matches({"Image": r"C:\Test.exe", "Text": "XYZ"}, fields)
    assert not matches({"Image": r"C:\AnotherTest.exe", "Text": "XYZ abc"}, fields)


def trace(level="directo", ds="SDWIN-200501225525", rule="normal", host="host", technique="T2000.1"):
    row = dict(day="1", host="HOST", step="1.A.1", technique="T2000", level=level, ids="1")
    event = dict(eid=1, line=4, utc_ms=1000, sha1="x")
    a = dict(id="a", host=host, ms=1000, rule=rule, tags=[technique])
    campaigns = {(ds, "u"): {"c": dict(pattern="P3", label="V")}}
    return trace_step(row, [event], {"x": "u"}, {(ds, "x"): [a]}, campaigns, {"a": 3}, Attack(), {"test"})[0]


def test_cross_dataset_and_indirect():
    assert trace(ds="otra")["alert"] == 0
    assert trace(level="indicio")["alert"] == 0
    assert trace(level="indicio")["any_campaign"] == 0
    with pytest.raises(ValueError, match="equipo"):
        trace(host="otro")


def test_exact_alert_and_direct_campaign_are_separate():
    r = trace(rule="test")
    assert r["aligned"] == r["alert"] == 1 and r["first_position"] == 3
    assert r["without_specific"] == r["campaign"] == 0
    assert r["direct_campaign"] == r["any_campaign"] == 1
    assert trace(technique="T3000")["aligned"] == 0


def test_captures_include_silent_and_deduplicate():
    rows = [dict(origen="corpus", verdad="completa", dataset_id=i, tecnicas="T1.2|T1|T0000")
            for i in range(3)]
    result = capture_coverage(Attack(), rows, [dict(dataset_id=1, tags=["T1.1", "T1.2"])])
    assert result["total"]["counts"] == {"hits": 1, "expected": 3, "without_alerts": 2}
    assert result["techniques"]["T1"]["percent"] == 33.33
    assert result["excluded"]["T0000"] == 3


def test_public_report():
    report = json.loads((OUT / "subpasos.json").read_text())
    rows = list(csv.DictReader((OUT / "subpasos.csv").open()))
    assert [r["step"] for r in rows] == [r["step"] for r in inventory()]
    for d, day in report["days"].items():
        for key, n in day["counts"].items():
            assert sum(int(r[key]) for r in rows if r["day"] == d) == n
    assert sum(int(r["confirmed"]) for r in rows) == 51
    assert sum(int(r["alert"]) for r in rows) == 13


def test_redaction(tmp_path):
    case = dict(id="secret-id", dataset="secret-dataset", pattern="P2", missing=["secret"])
    event = dict(tfg=dict(source_channel="security", source_event_id=1),
                 time=999999, device=dict(hostname="secret-device"), rule="secret-rule",
                 process=dict(name="secret.exe", cmd_line="secret-user", pid=654321),
                 src_endpoint=dict(ip="secret-ip"), actor=dict(user=dict(name="secret-user")))
    record = blind(case, {"k": event}, "abc")
    assert record["events"][0][0] == 0 and record["missing"] == 1
    assert "secret" not in json.dumps(record)
    folder = tmp_path / "blind"
    prepare([(case, {"k": event})], folder)
    html = (folder/"Zenit-revision.html").read_text()
    assert "secret" not in html and "999999" not in html and "/*DATA*/" not in html
    with pytest.raises(FileExistsError):
        prepare([], folder)


def test_review_score_and_disagreements():
    key = dict(batch="test", key={"a": dict(pattern="P3"), "b": dict(pattern=None)})
    a = dict(code="a", activity="maliciosa", patterns=["P3", "P1"], reason="eventos")
    b = dict(code="b", activity="indeterminada", patterns=[], reason="falta contexto")
    form = read_answers(key, dict(batch="test", answers=[a, b]))
    assert classify("P3", a) == "V" and classify("P2", a) == "M"
    assert classify("P3", b) == "?"
    result = compare(key, [form])
    assert "comparison" not in result["campaign"]
    assert result["single"]["reviews"][0]["upper"] == 1
    result = compare(key, [form, dict(a=dict(a, patterns=[]), b=b)])
    assert result["campaign"]["disagreements"] == ["a"]
    assert agreement([("V", "V")])["kappa"] is None
    assert agreement([("V", "M"), ("M", "V")])["kappa"] == -1
    for bad in ([a], [a, a], [dict(a, reason=" "), b], [a, dict(b, patterns=["P1"])]):
        with pytest.raises(ValueError):
            read_answers(key, dict(batch="test", answers=bad))
