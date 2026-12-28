"""Lo que publica el servicio por cada registro, y la memoria que hereda otro proceso. Sin Redpanda."""
import json

import pytest

from detection.v4.correlacion import PASOS, sql
from detection.v4.guardar import con_alerta
from detection.v4.lote import PROPIAS
from detection.v4.motor import DIA, HORA, Motor, RECUERDA, Repetidas
from detection.v4.servicio import ALERTAS, EVENTOS, EVIDENCIAS, MEMORIA, procesar, SENALES
from pipeline.jobs import sink_campaigns
from pipeline.normalize.registry import UnmappedEvent

REGLA = """
title: Acceso al fichero de prueba
id: {id}
status: test
level: {nivel}
logsource: {{product: windows, service: security}}
detection:
    selection: {{EventID: [4656, 4663], ObjectName|endswith: secreto.txt}}
    condition: selection
"""


@pytest.fixture
def motor(tmp_path):
    for i, nivel in enumerate(("high", "low")):
        (tmp_path/f"{nivel}.yml").write_text(REGLA.format(id=f"00000000-0000-4000-8000-00000000000{i}", nivel=nivel))
    return Motor([tmp_path])


def acceso(numero, segundo, asa="0x1", equipo="PC1"):
    return json.dumps(dict(Channel="Security", EventID=numero, Hostname=equipo, **{"@timestamp": f"2020-05-02T10:00:{segundo:02}.000Z"},
                           ProcessId="0x10", HandleId=asa, ObjectName="C:\\secreto.txt", ObjectType="File",
                           RecordNumber=segundo)).encode()


def temas(salen):
    return sorted(t for t, _, _ in salen)


def test_una_alerta_es_evidencia_y_una_senal_nueva_no(motor):
    assert temas(procesar(motor, Repetidas(), acceso(4656, 1))) == sorted(
        [EVENTOS, ALERTAS, EVIDENCIAS, SENALES, MEMORIA, MEMORIA])


def test_el_uso_no_repite_la_peticion_ni_aunque_cambie_de_proceso(motor):
    memoria = Repetidas()
    heredada = Repetidas()
    for tema, clave, valor in procesar(motor, memoria, acceso(4656, 1)):
        if tema == MEMORIA:   # Lo que hace `recordar`
            heredada.ultima[tuple(json.loads(clave))] = tuple(json.loads(valor))
    assert heredada.ultima == memoria.ultima
    assert temas(procesar(motor, heredada, acceso(4663, 2))) == [EVENTOS]
    assert ALERTAS in temas(procesar(motor, Repetidas(), acceso(4663, 2)))   # Sin memoria volvería a avisar


def test_una_secuencia_sigue_en_otro_proceso_y_por_otra_copia():
    motor, heredada = Motor([PROPIAS]), Repetidas()
    comun = dict(Channel="Microsoft-Windows-Sysmon/Operational", Hostname="PC1")
    kit, avisos = "C:\\Windows\\Temp\\kit.exe", []
    for n, registro in enumerate((dict(EventID=11, Image="C:\\Windows\\Temp\\python.exe", TargetFilename=kit),
                                  dict(EventID=1, Image="C:\\Users\\ana\\kit.exe", ParentImage="C:\\Windows\\System32\\cmd.exe"),
                                  dict(EventID=23, Image="C:\\Windows\\System32\\cmd.exe", TargetFilename="C:\\Users\\ana\\kit.exe"))):
        # Cada registro lo lee un proceso nuevo, que solo sabe lo que dejó apuntado el anterior.
        memoria, heredada = heredada, Repetidas()
        heredada.ultima.update(memoria.ultima)
        registro = json.dumps({**comun, **registro, "TimeCreated": f"2026-01-01T00:0{n}:00.000Z", "RecordNumber": n}).encode()
        for tema, clave, valor in procesar(motor, memoria, registro):
            if tema == MEMORIA:
                heredada.ultima[tuple(json.loads(clave))] = tuple(json.loads(valor))
            elif tema == ALERTAS:
                avisos.append((n, json.loads(valor)["rule_title"]))
    assert (2, "Herramienta que se copia, se ejecuta y se borra") in avisos


def test_el_origen_declarado_dice_como_leer_el_registro(motor):
    fuente = dict(host_name="PC1", log_name="Security", event_id="4656", record_number="7", source_name="Security",
                  event_original_time="2022-07-06T06:00:00.000Z", ObjectName="C:\\secreto.txt", ObjectType="File",
                  ProcessId="0x10", HandleId="0x1")
    registro = json.dumps(dict(_id="a", _source=fuente)).encode()
    assert ALERTAS in temas(procesar(motor, Repetidas(), registro, "c", "1", "comiset-real"))
    with pytest.raises(UnmappedEvent):
        procesar(motor, Repetidas(), registro, "c", "1", "otro")


def test_la_memoria_se_publica_tambien_cuando_solo_cambia_ella(motor):
    memoria = Repetidas()
    procesar(motor, memoria, acceso(4663, 2))
    # La petición es anterior y llega después: ya se contó con su uso, pero hay que recordar que era suya.
    assert temas(procesar(motor, memoria, acceso(4656, 1))) == sorted([EVENTOS, MEMORIA, MEMORIA])


def test_lo_que_no_se_puede_leer_lanza_su_motivo(motor):
    with pytest.raises(ValueError):
        procesar(motor, Repetidas(), b"{a medias")
    with pytest.raises(ValueError, match="hora"):
        procesar(motor, Repetidas(), acceso(4656, 1).replace(b"2020-05-02T", b"ayer "))
    with pytest.raises(UnmappedEvent):
        procesar(motor, Repetidas(), b'{"Channel": "Otro", "EventID": 1, "Hostname": "PC1"}')


def test_olvida_lo_de_hace_mas_de_un_dia_de_cada_equipo():
    memoria = Repetidas()
    memoria.techo = 3
    for equipo, valor, ms in (("PC1", "viejo", 0), ("PC1", "nuevo", DIA+HORA), ("PC2", "suyo", 0)):
        memoria((("c", equipo, "regla", valor), 1), ms)
    assert memoria.olvidar() == [("c", "PC1", "regla", "viejo")]
    assert len(memoria.ultima) == 2 and memoria.techo == RECUERDA
    assert memoria.olvidar() == []


class Almacen:
    """Hace de ClickHouse: qué identificadores hay en cada tabla."""

    def __init__(self, **tablas):
        self.tablas = tablas

    def query(self, consulta, parameters):
        tabla = consulta.split(" FROM ")[1].split()[0]
        return type("R", (), dict(result_rows=[(u,) for u in parameters["u"] if u in self.tablas[tabla]]))


def campana(*uids):
    fila = ["c1", "P1"]+[None]*(len(sink_campaigns.COLUMNS)-2)
    fila[sink_campaigns.COLUMNS.index("related_event_uids")] = list(uids)
    return fila


def test_una_campana_necesita_una_alerta():
    ch = Almacen(alerts_v4={"a"}, signals_v4={"s", "t"})
    assert con_alerta(ch, [campana("a", "s")]) == [campana("a", "s")]
    assert con_alerta(ch, [campana("s", "t")]) == []
    with pytest.raises(RuntimeError, match="sin guardar"):
        con_alerta(ch, [campana("s", "aún no")])


def test_las_consultas_de_la_v2_leen_y_escriben_en_los_temas_de_la_v4():
    for paso in PASOS:
        comun, trabajo = sql(paso)
        for resto in ("'det.alerts'", "'norm.events'", "'det.campaigns'", f"'det.{paso[:2]}_flujo'"):
            assert resto not in comun
        assert comun.count("'topic'") == comun.count("read_committed") >= 3 and f"'{EVIDENCIAS}'" in comun
        assert "INSERT" in trabajo and "    ORDER BY ts, " in comun   # Dos evidencias a la vez, siempre en el mismo orden
