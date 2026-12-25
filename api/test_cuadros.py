"""Pruebas de los cuadros de observabilidad, sin Prometheus ni bases de datos."""
import json
from datetime import datetime, timezone

import pytest

from api import cuadros

EN = datetime(2026, 12, 17, 16, 50, tzinfo=timezone.utc)


def test_cada_registro_leido_acaba_normalizado_o_apartado():
    cargas, etapas = cuadros.repartir({
        "raw.host.windows": 100, "norm.events": 97, "dlq.normalize": 3, "raw.fa.fa-day2-20261107.host.windows": 50,
        "norm.fa.fa-day2-20261107.events": 50, "raw.net.zeek": 9, "norm.fa.fa-zeek-20261107.events": 9, "det.v2.f3.alerts": 7,
        "dlq.fa.fa-day2-20261107.detect": 0, "dlq.v2.f3.detect": 0, "__consumer_offsets": 40})
    assert cargas == [{"load": "corpus", "raw": 100, "normalized": 97, "rejected": 3},
                      {"load": "fa-day2-20261107", "raw": 50, "normalized": 50, "rejected": 0},
                      {"load": "fa-zeek-20261107", "raw": 9, "normalized": 9, "rejected": 0}]
    por_etapa = {e["stage"]: (e["topics"], e["messages"]) for e in etapas}
    assert por_etapa == {"raw": (3, 159), "normalized": (3, 156), "rejected": (1, 3), "internal": (1, 40), "detected": (1, 7), "other": (2, 0)}


def falso(respuestas):
    def prometheus(ruta, query, **_):
        if ruta == "query_range":
            return [{"metric": {}, "values": [[EN.timestamp() - 60, "0.123456789"], [EN.timestamp(), "2"]]}]
        return respuestas.get(query, [])
    return prometheus


UP = [{"metric": {"job": j}, "value": [0, v]} for j, v in (("redpanda", "1"), ("clickhouse", "0"))]


def test_una_medida_reune_servicios_mensajes_y_series(monkeypatch):
    monkeypatch.setattr(cuadros, "_prometheus", falso({
        "up": UP, cuadros.MENSAJES: [{"metric": {"redpanda_topic": "raw.host.windows"}, "value": [0, "12"]}],
        "sum(redpanda_cluster_partitions)": [{"metric": {}, "value": [0, "408"]}]}))
    m = cuadros.medir(EN)
    assert (m["measured_at"], m["live"], m["topics"], m["partitions"]) == (EN, False, 1, 408)
    assert m["services"] == [{"name": "clickhouse", "up": False}, {"name": "redpanda", "up": True}]
    assert m["flink"] == {"task_managers": 0, "slots_free": 0, "running_jobs": 0}      # sin dato, nada en marcha
    assert [s["metric"] for s in m["series"]] == list(cuadros.SERIES)
    assert m["series"][0]["points"][0] == (int(EN.timestamp()) - 60, 0.123457)
    assert cuadros.medir()["live"] is True


def test_si_prometheus_esta_parado_se_da_la_ultima_medida(monkeypatch, tmp_path):
    monkeypatch.setenv("TFG_PROMETHEUS", "http://127.0.0.1:1")
    guardada = tmp_path / "cuadro.json"
    guardada.write_text(json.dumps({"measured_at": "2026-12-17T16:50:00Z", "live": True, "topics": 147}))
    monkeypatch.setattr(cuadros, "GUARDADA", guardada)
    c = cuadros.plataforma(lambda sql: [{"name": "events", "bytes": 1, "raw_bytes": 9}], lambda consulta: [{"n": 5}])
    assert (c["live"], c["topics"], c["tables"][0]["name"], c["relationships"]) == (False, 147, "events", 5)
    with pytest.raises(cuadros.SinMetricas):       # al guardar una medida no vale otra que la que se pide
        cuadros.plataforma(None, None, EN)


def test_un_historico_vacio_no_se_toma_por_todo_parado(monkeypatch):
    monkeypatch.setattr(cuadros, "_prometheus", falso({}))
    with pytest.raises(cuadros.SinMetricas):
        cuadros.medir(EN)
