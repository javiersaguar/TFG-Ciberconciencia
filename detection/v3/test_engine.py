"""Pruebas del motor. No necesitan Docker ni la reserva."""
import base64
import hashlib
import json
from types import SimpleNamespace

import pytest

from detection.v3.engine import Detector, discovery, eligible, family
from detection.v3.flink import PAGE, assemble, init_sql, job_sql
from detection.v3.lab import STEPS
from pipeline.jobs.sink_campaigns import a_fila


def test_services():
    assert eligible(None, "")
    assert eligible("Security", " SECURITY ")
    assert eligible("sysmon", "Microsoft-Windows-Sysmon/Operational")
    assert eligible("powershell", "Windows PowerShell")
    assert not eligible("application", "Windows PowerShell")
    assert not eligible("security", "system")
    assert not eligible("application", None)
    assert not eligible("unsupported", "security")


def test_prefilter(monkeypatch):
    def rule(service):
        return SimpleNamespace(rule=SimpleNamespace(logsource=SimpleNamespace(service=service)))
    sec, app, general = rule("security"), rule("application"), rule(None)
    detector = Detector([sec, app, general])
    monkeypatch.setattr("detection.v3.engine.evaluate_all", lambda rules, obj: rules)
    assert detector.detect({"tfg": {"source_channel": "Security"}}) == (sec, general)
    assert detector.detect({"tfg": {"source_channel": "application"}}) == (app, general)
    assert detector.detect({}) == (general,)


def alert(i, technique="T1016", dataset="a", host="pc", time=None):
    return dict(alert_id=str(i)*40, time=i if time is None else time, rule_id=technique,
                rule_title="regla", attack=dict(technique_ids=[technique]), device=dict(hostname=host),
                tfg=dict(dataset_id=dataset), source_event=dict(type_uid=100701), event_hash=str(i))


def test_window_order_and_finding():
    alerts = [alert(1), alert(2, "T1087.002"), alert(3, time=600001)]
    result, = discovery(reversed(alerts))
    assert list(discovery(alerts+alerts)) == [result]
    assert result["finding_info"]["related_events_count"] == 3
    assert a_fila(result)[1] == "P4"
    assert result["duration"] == 600000
    assert [s["name"] for s in result["tfg"]["stages"]] == ["red", "identidades"]
    assert len(list(discovery([alert(i, "T1016" if i%2 else "T1082") for i in range(6)]))) == 2


@pytest.mark.parametrize("change", [
    {"time": 600002}, {"time": 2}, {"event_hash": "1"}, {"device": dict(hostname="otro")},
    {"tfg": dict(dataset_id="b")}, {"source_event": dict(type_uid=100703)},
    {"attack": dict(technique_ids=["T1016", "T1082"])}, {"rule_id": "T1016"},
])
def test_distinct(change):
    assert not list(discovery([alert(1), alert(2), alert(3, "T1082") | change]))


def test_ambiguous():
    assert family(alert(1) | {"attack": dict(technique_ids=["T1016", "T1033"])}) is None
    assert not list(discovery([alert(1), alert(2), alert(3, "T1049")]))


def test_pages():
    doc, = discovery([alert(1), alert(2), alert(3, "T1082")])
    doc["message"] = "á"*1_700_000
    raw = json.dumps(doc, ensure_ascii=False).encode()
    encoded = base64.b64encode(raw)
    count = (len(encoded)+PAGE-1)//PAGE
    digest = hashlib.sha256(raw).hexdigest()
    pages = [f"Z3|{digest}|{i}|{count}|".encode()+encoded[i*PAGE:(i+1)*PAGE] for i in range(count)]
    assert assemble(reversed(pages)) == [doc]
    for broken in (pages[:-1], pages+pages[:1], [pages[0][:-4]+b"AAAA", *pages[1:]],
                   [pages[0].replace(b"Z3|", b"Z4|")], [b"Z3|abc|0|129|a"]):
        with pytest.raises(ValueError):
            assemble(broken)


def test_sql_contract():
    for step in STEPS:
        init = init_sql(step[:2])
        assert "det.campaigns.v3.pages" in init
        assert ("COUNT(DISTINCT event_hash)" in init) == step.startswith("p1")
        assert ("TO_BASE64" in job_sql(step)) == step.endswith("_emision")
