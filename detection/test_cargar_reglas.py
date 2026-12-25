"""Pruebas del catálogo de reglas, sin ClickHouse."""
from datetime import datetime, timezone

import pytest

from detection import cargar_reglas

REGLA = r"""
title: Volcado de LSASS
id: 11111111-2222-3333-4444-555555555555
status: test
description: |
    Alguien lee la memoria
    de LSASS.
author: Ana Pérez, Luis Gil
tags: [attack.credential-access, attack.t1003.001]
logsource: {category: process_creation, product: windows}
detection:
    s: {Image|endswith: '\m.exe'}
    condition: s
falsepositives: ["Unknown", "Un inventario   de software"]
level: high
"""


def test_lee_lo_que_hace_falta_para_explicar_una_alerta(tmp_path, monkeypatch):
    monkeypatch.setattr(cargar_reglas, "SIGMA", tmp_path)
    carpeta = tmp_path / "rules" / "windows" / "process_access"
    carpeta.mkdir(parents=True)
    (carpeta / "lsass.yml").write_text(REGLA, encoding="utf-8")
    [f] = cargar_reglas.leer([carpeta], "abc", datetime(2026, 12, 24, tzinfo=timezone.utc))
    assert f["author"] == "Ana Pérez, Luis Gil"                       # la licencia pide conservarla
    assert f["description"] == "Alguien lee la memoria de LSASS."
    assert f["false_positives"] == ["Un inventario de software"]      # «Unknown» no dice nada
    assert (f["level"], f["technique_ids"], f["tactic_ids"]) == ("high", ["T1003.001"], ["credential-access"])
    assert f["path"] == "rules/windows/process_access/lsass.yml" and set(f) == set(cargar_reglas.COLUMNAS)


def test_sin_reglas_no_se_toca_la_tabla():
    with pytest.raises(SystemExit):
        cargar_reglas.cargar(None, [])
