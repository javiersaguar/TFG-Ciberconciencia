"""Pruebas de procedencia y de verificación sin acceso a los originales."""
import gzip
import json

import pytest

from eval.reserve.adapter import read_csv
from eval.v3.reference import FILES, OUT, parse
from eval.v3.report import PACKAGE, outputs

XML = """<Event xmlns="urn:windows"><System><EventID>1</EventID>
<TimeCreated SystemTime="2026-01-02T03:04:05.1234567Z"/>
<Computer>Equipo</Computer><Channel>Security</Channel><EventRecordID>42</EventRecordID>
<Provider Name="ejemplo"/></System><EventData><Data Name="Image">nombre</Data></EventData></Event>"""


def test_parse():
    doc = parse(XML)
    assert (doc["EventID"], doc["RecordNumber"], doc["Hostname"]) == (1, 42, "Equipo")
    assert doc["Image"] == "nombre" and doc["Channel"] == "security"
    assert doc["TimeCreated"] == "2026-01-02T03:04:05.123456Z"


def test_reject_ambiguous():
    with pytest.raises(ValueError, match="UTC"):
        parse(XML.replace("7Z", "7"))
    with pytest.raises(ValueError, match="duplicado"):
        parse(XML.replace("</EventData>", '<Data Name="Image">otro</Data></EventData>'))


def test_sources():
    inventory = json.loads((OUT/"sources.json").read_text())
    assert len(FILES) == 13 and set(inventory["files"]) == set(FILES)
    assert inventory["unique"] == 216912
    for group in inventory["files"].values():
        assert group["events"] == group["normalized"] + sum(group["rejected"].values())
    rows = read_csv(OUT/"reference.csv")
    assert len({(r["file"], r["ordinal"]) for r in rows}) == len(rows) == 32
    assert len({r["unit"] for r in rows}) == 17


def test_offline():
    products = outputs(PACKAGE.read_bytes())
    for name, value in products.items():
        assert value == (OUT/name).read_bytes()
    result = json.loads(products["summary.json"])
    assert result["runs"][0] == result["runs"][1]
    assert sum(group["units"] for group in result["groups"].values()) == 85
    assert result["control"]["largest"] < 1048576 < result["control"]["bytes"]


def test_tampering():
    doc = json.loads(gzip.decompress(PACKAGE.read_bytes()))
    doc["versions"]["v3"]["alerts"].popitem()
    with pytest.raises(ValueError, match="dos series"):
        outputs(gzip.compress(json.dumps(doc).encode()))
