"""Pruebas sin Docker, credenciales ni datos de OTRF."""
import gzip
import json

import pytest

from eval.reserve.adapter import adapt, OUT, read_csv
from eval.reserve.reference import pair, validate
from eval.reserve.report import PACKAGE, outputs, stage


def legacy():
    return dict(log_name="Security", event_id=4688, computer_name="host", record_number=99,
                **{"@timestamp": "2019-05-14T20:00:00.000Z"})


def test_formats():
    doc = legacy()
    assert adapt("empire", doc)["RecordNumber"] == 99
    doc["user_data"] = {"x": "dato"}
    assert adapt("empire", doc)["x"] == "dato"
    doc["event_data"] = {"x": "principal"}
    assert adapt("empire", doc)["x"] == "principal"
    nested = dict(channel="System", event_id="7045", computer_name="pc", record_id="10",
                  event_data={"Channel": "otro", "test": "valor"})
    event = adapt("caldera", {"winlog": nested, "@timestamp": doc["@timestamp"]})
    assert (event["Channel"], event["EventID"], event["test"]) == ("system", 7045, "valor")
    assert nested["event_data"]["Channel"] == "otro"


@pytest.mark.parametrize("change", [{"@timestamp": "2019-05-14T20:00:00"},
                                     {"computer_name": ""}, {"event_data": []}])
def test_require_identity(change):
    with pytest.raises(ValueError):
        adapt("empire", legacy() | change)


def test_pair():
    a = dict(Hostname="HOST", ProcessId=12, Image="a.exe", **{"@timestamp": "2019-05-14T20:00:02.000Z"})
    b = dict(adapt("empire", legacy()), NewProcessId="0xc", NewProcessName="A.exe")
    assert pair(a, b)
    for change in (dict(Hostname="other"), dict(NewProcessId="0xd"), dict(NewProcessName="b.exe"),
                   dict(EventID=4689), {"@timestamp": "2019-05-14T19:59:59.999Z"}):
        assert not pair(a, b | change)


def test_anchor():
    anchor = dict(host="host", step="11.A.1", utc="20:00:00", eid="4624", signal="", terms="")
    event = adapt("empire", legacy() | dict(event_id=4624, event_data={"LogonType": 10}))
    validate(anchor, event)
    with pytest.raises(ValueError, match="hora"):
        validate(anchor | dict(step="1.A.1"), event)


def test_stage():
    assert stage("sin_plan", [], 0, [], []) == "sin_plan"
    assert stage("hoja", [], 0, [], []) == "sin_evidencia_anotada"
    assert stage("hoja", [1], 0, [], []) == "sin_normalizar"
    assert stage("hoja", [1], 1, [], []) == "sin_alerta"
    assert stage("hoja", [1], 1, [], ["directa"]) == "campaña"


def test_public():
    docs = outputs(PACKAGE.read_bytes())
    for name, value in docs.items():
        assert value == (OUT/name).read_bytes()
    result = json.loads(docs["resumen.json"])
    c, e = result["caldera"], result["empire"]
    assert c["transport_failure"] == {"size": 3306151, "limit": 1048576}
    assert len(c["transport_only"]) == 1 and not c["campaigns"]
    assert e["transport_failure"] is None and not e["transport_only"]
    for row, counts in [(c, (44, 23, 10)), (e, (60, 45, 15))]:
        assert tuple(row["main"][key] for key in ("steps", "confirmed", "alerted")) == counts
        assert row["normalized"] + row["rejected"] == row["lines"]
    inventory = read_csv(OUT/"planes.csv")
    assert len(inventory) == 105 and sum(r["plan"] == "solo_hoja" for r in inventory) == 1
    assert len({k for r in inventory for k in r["mitre_rows"].split("|") if k}) == 136


def test_reject_modified_bundle():
    doc = json.loads(gzip.decompress(PACKAGE.read_bytes()))
    doc["caldera"]["cep"]["failure"] = None
    with pytest.raises(ValueError, match="dos series"):
        outputs(gzip.compress(json.dumps(doc).encode()))
