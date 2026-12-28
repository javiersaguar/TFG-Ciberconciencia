import json
from types import SimpleNamespace

import pytest

from eval.v4 import medir


@pytest.fixture
def motor(monkeypatch):
    """Reglas sobre Sysmon 1, que COMISET trae, y una sobre el 22, que no."""
    def regla(nombre, senal=False, evento=1):
        return [SimpleNamespace(senal=senal, fuente=dict(canal="sysmon", evento=evento),
                                summary=dict(rule_title=nombre, rule_level="low" if senal else "high"),
                                sigma=SimpleNamespace(detection=SimpleNamespace(parsed_condition=[])))]
    falso = SimpleNamespace(reglas={n: regla(n) for n in ("justa", "ruidosa", "simulada", "guiones", "dedale")}
                            | dict(dns=regla("dns", evento=22), baja=regla("baja", senal=True)))
    monkeypatch.setattr(medir, "Motor", lambda _: falso)
    monkeypatch.setattr(medir, "ids_v2", lambda: {"ruidosa"})
    return falso


COMISET = dict(registros=10, distintas=0, horas_de_equipo=1000, con_procesos_nuevos=400, del_guion={},
               por_registro={"sysmon 1": 10}, por_id=dict(justa=10, ruidosa=11, baja=500))
DEDALE = dict(registros=10, distintas=0, horas_de_equipo=600, con_procesos_nuevos=600, del_guion=dict(simulada=90, baja=2),
              por_registro={"sysmon 1": 9, "sysmon 22": 1}, por_id=dict(justa=6, dedale=7, baja=80))


def test_vara(motor, tmp_path):
    """Salen las que pasan de 0,01 por equipo y hora, y las del laboratorio cuyo registro no trae COMISET."""
    (tmp_path/"ruido.json").write_text(json.dumps(COMISET))
    (tmp_path/"dedale.json").write_text(json.dumps(DEDALE))
    base = [dict(rule_id=u, dataset=medir.LINEA_BASE) for u in ("guiones", "dns", "baja")]
    (tmp_path/"origen.jsonl").write_text("".join(json.dumps(o)+"\n" for o in base))
    salen = medir.senales(tmp_path)
    assert salen.keys() == {"ruidosa", "dedale", "dns"}
    assert not salen["ruidosa"]["nueva"] and salen["dedale"]["nueva"]


def test_clasificar(motor):
    """Lo que lanza el guion de DEDALE va aparte y no cuenta como ruido."""
    r = medir.clasificar(DEDALE, motor)
    assert r["reglas"] == {"dedale (high)": 7, "justa (high)": 6} and r["por_hora"] == round(13/600, 3)
    assert r["senales"]["reglas"] == {"baja (low)": 80} and r["del_guion"] == {"simulada (high)": 90}
    assert "programas" not in r
