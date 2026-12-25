"""Los cuadros de observabilidad del portal: la salud de la plataforma, la calidad de los datos y lo que detectan las reglas.

Responden a lo mismo que los de Grafana (infra/grafana/dashboards), pero con la detección vigente. El navegador pide un
cuadro por su nombre y no manda consultas: están todas aquí.

Lo que hace la máquina lo mide Prometheus. Si está parado, se da la última medida guardada, con su fecha.
"""
import json
import os
import re
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode

from graph.pipeline import CAMPANAS

GUARDADA = Path("eval/portal/cuadro-plataforma.json")
ESPERA_S = 2
VENTANA_S = 45 * 60
PASO_S = 60
MENSAJES = "sum(redpanda_kafka_max_offset) by (redpanda_topic)"
SERIES = {"flink_jobmanager_heap": "sum(flink_jobmanager_Status_JVM_Memory_Heap_Used)",
          "flink_taskmanager_heap": "sum(flink_taskmanager_Status_JVM_Memory_Heap_Used)",
          "flink_jobmanager_cpu": "avg(flink_jobmanager_Status_JVM_CPU_Load)",
          "flink_taskmanager_cpu": "avg(flink_taskmanager_Status_JVM_CPU_Load)",
          "clickhouse_memory": "sum(ClickHouseAsyncMetrics_MemoryResident)",
          "clickhouse_queries": "sum(rate(ClickHouseProfileEvents_Query[1m]))",
          "kafka_bytes": "sum(rate(redpanda_kafka_request_bytes_total[1m]))"}
FLINK = {"task_managers": "sum(flink_jobmanager_numRegisteredTaskManagers)", "slots_free": "sum(flink_jobmanager_taskSlotsAvailable)",
         "running_jobs": "sum(flink_jobmanager_numRunningJobs)"}

# raw.host.windows, raw.fa.fa-day2-20261107.host.windows, norm.fa.<carga>.events, dlq.normalize…
TOPIC = re.compile(r"(raw|norm|dlq)\.(?:fa\.([\w-]+)\.)?(host\.windows|net\.zeek|events|normalize)")
ETAPA = {"raw": "raw", "norm": "normalized", "dlq": "rejected"}
CARGA_DE = {"raw.net.zeek": "fa-zeek-20261107"}      # el único topic de entrada que no lleva el nombre de su carga
INTERNOS = {"__consumer_offsets", "controller", "id_allocator"}


class SinMetricas(RuntimeError):
    """Prometheus no responde o no tiene datos en ese momento."""


def _prometheus(ruta, **parametros):
    base = os.environ.get("TFG_PROMETHEUS", "http://127.0.0.1:9090")
    try:
        with urllib.request.urlopen(f"{base}/api/v1/{ruta}?{urlencode(parametros)}", timeout=ESPERA_S) as r:
            return json.load(r)["data"]["result"]
    except (OSError, ValueError, KeyError) as error:
        raise SinMetricas("Prometheus") from error


def repartir(mensajes):
    """De los mensajes de cada topic, los de cada carga (leídos, normalizados y rechazados) y los de cada etapa."""
    cargas, etapas = {}, {}
    for topic, n in mensajes.items():
        partes = TOPIC.fullmatch(topic)
        etapa = ETAPA[partes[1]] if partes else "detected" if topic.startswith("det.") else "internal" if topic in INTERNOS else "other"
        total = etapas.setdefault(etapa, {"stage": etapa, "topics": 0, "messages": 0})
        total["topics"] += 1
        total["messages"] += n
        if partes:
            carga = CARGA_DE.get(topic, partes[2]) or "corpus"
            cargas.setdefault(carga, {"load": carga, "raw": 0, "normalized": 0, "rejected": 0})[etapa] += n
    return sorted(cargas.values(), key=lambda c: (-c["raw"], c["load"])), sorted(etapas.values(), key=lambda e: -e["messages"])


def medir(momento=None):
    """Lo que dice Prometheus de la plataforma ahora, o en un momento guardado de su histórico."""
    en = momento.timestamp() if momento else datetime.now(timezone.utc).timestamp()
    valor = lambda consulta: next((float(r["value"][1]) for r in _prometheus("query", query=consulta, time=en)), 0)
    servicios = [{"name": r["metric"]["job"], "up": r["value"][1] == "1"} for r in _prometheus("query", query="up", time=en)]
    if not servicios:
        raise SinMetricas("Prometheus")
    mensajes = {r["metric"]["redpanda_topic"]: int(float(r["value"][1])) for r in _prometheus("query", query=MENSAJES, time=en)}
    cargas, etapas = repartir(mensajes)
    series = [{"metric": nombre, "points": [(int(t), float(f"{float(v):.6g}")) for r in _prometheus(
        "query_range", query=consulta, start=en - VENTANA_S, end=en, step=PASO_S) for t, v in r["values"]]}
        for nombre, consulta in SERIES.items()]
    return {"measured_at": datetime.fromtimestamp(en, timezone.utc), "live": momento is None,
            "services": sorted(servicios, key=lambda s: s["name"]), "topics": len(mensajes),
            "partitions": int(valor("sum(redpanda_cluster_partitions)")), "loads": cargas, "stages": etapas,
            "flink": {nombre: int(valor(consulta)) for nombre, consulta in FLINK.items()}, "series": series}


def _medida():
    try:
        return medir()
    except SinMetricas:
        return json.loads(GUARDADA.read_text(encoding="utf-8")) | {"live": False}


def plataforma(consulta, grafo, momento=None):
    """Lo que ha pasado por la plataforma, lo que hace la máquina y lo que ocupa lo guardado."""
    medida = medir(momento) if momento else _medida()
    # Sin filas: hasta que ClickHouse las junta, una tabla guarda también las versiones viejas.
    tablas = consulta("SELECT table AS name, sum(bytes_on_disk) AS bytes, sum(data_uncompressed_bytes) AS raw_bytes "
                      "FROM system.parts WHERE active AND database = 'tfg' AND NOT endsWith(table, '_legacy') AND NOT endsWith(table, '_dedup') "
                      "GROUP BY table ORDER BY bytes DESC, name")
    nodos = grafo("MATCH (n) WITH [l IN labels(n) WHERE NOT l IN ['StixObject', 'TfgObject']][0] AS name, count(*) AS nodes "
                  "WHERE name IS NOT NULL RETURN name, nodes ORDER BY nodes DESC, name")
    return medida | {"tables": tablas, "graph": nodos, "relationships": grafo("MATCH ()-[r]->() RETURN count(r) AS n")[0]["n"]}


def calidad(consulta):
    """De qué capturas y canales vienen los eventos guardados y qué les falta."""
    total = consulta("SELECT count() AS events, uniqExact(dataset_id) AS datasets, uniqExact(device_hostname) AS devices, "
                     "countIf(toUnixTimestamp(time) = 0) AS without_time, countIf(record_number = 0 AND NOT startsWith(source_channel, 'zeek')) "
                     "AS without_record, countIf(actor_process_name = '') AS without_process, round(avg(length(raw))) AS mean_bytes "
                     "FROM tfg.events FINAL")[0]
    tipos = consulta("SELECT source_channel AS channel, source_event_id AS event_id, any(class_name) AS class_name, count() AS events, "
                     "uniqExact(dataset_id) AS datasets, countIf(actor_process_name = '') AS without_process "
                     "FROM tfg.events FINAL GROUP BY channel, event_id ORDER BY events DESC, channel, event_id")
    tramos = consulta("SELECT dataset_id, source_channel AS channel, min(time) AS first_seen, max(time) AS last_seen, count() AS events "
                      "FROM tfg.events FINAL WHERE dataset_id IN (SELECT dataset_id FROM tfg.incidents FINAL WHERE attack_group != '') "
                      "GROUP BY dataset_id, channel ORDER BY dataset_id, events DESC")
    capturas = consulta(
        "SELECT v.dataset_id AS dataset_id, v.titulo AS title, v.origen AS origin, v.verdad AS truth, e.n AS events, e.equipos AS devices, "
        "a.n AS alerts, i.n AS incidents FROM (SELECT * FROM tfg.verdad_datasets FINAL) AS v "
        "LEFT JOIN (SELECT dataset_id, count() AS n, uniqExact(device_hostname) AS equipos FROM tfg.events FINAL GROUP BY dataset_id) AS e "
        "ON e.dataset_id = v.dataset_id "
        f"LEFT JOIN (SELECT dataset_id, uniqExact(alert_id) AS n FROM tfg.alerts_{CAMPANAS} GROUP BY dataset_id) AS a ON a.dataset_id = v.dataset_id "
        "LEFT JOIN (SELECT dataset_id, count() AS n FROM tfg.incidents FINAL GROUP BY dataset_id) AS i ON i.dataset_id = v.dataset_id "
        "ORDER BY incidents DESC, alerts DESC, events DESC, dataset_id")
    return total | {"types": tipos, "spans": tramos, "captures": capturas}


def deteccion(consulta):
    """Qué reglas y técnicas saltan más, y las señales que se marcan al normalizar."""
    alertas = f"tfg.alerts_{CAMPANAS}"
    total = consulta("SELECT uniqExact(alert_id) AS alerts, uniqExact(rule_id) AS rules_fired, uniqExact(device_hostname) AS devices, "
                     f"uniqExact(dataset_id) AS datasets FROM {alertas}")[0]
    reglas = consulta("SELECT rule_id, any(rule_title) AS title, any(rule_level) AS level, uniqExact(alert_id) AS alerts, "
                      f"uniqExact(device_hostname) AS devices, uniqExact(dataset_id) AS datasets FROM {alertas} "
                      "GROUP BY rule_id ORDER BY alerts DESC, title LIMIT 25")
    tecnicas = consulta(f"SELECT technique_id, uniqExact(alert_id) AS alerts FROM (SELECT alert_id, arrayJoin(technique_ids) AS technique_id "
                        f"FROM {alertas}) GROUP BY technique_id ORDER BY alerts DESC, technique_id LIMIT 15")
    niveles = consulta(f"SELECT rule_level AS name, uniqExact(alert_id) AS n FROM {alertas} GROUP BY name ORDER BY n DESC")
    senales = consulta("SELECT countIf(signal_lsass_access) AS lsass_access, countIf(signal_suspicious_access) AS suspicious_access, "
                       "countIf(signal_dump_module) AS dump_module, countIf(signal_dump_file) AS dump_file, countIf(signal_log_cleared) "
                       "AS log_cleared, countIf(signal_remote_logon) AS remote_logon FROM tfg.events FINAL")[0]
    clases = consulta("SELECT class_name AS name, count() AS n FROM tfg.events FINAL GROUP BY name ORDER BY n DESC, name")
    procesos = consulta("SELECT actor_process_name AS name, count() AS n FROM tfg.events FINAL WHERE name != '' GROUP BY name "
                        "ORDER BY n DESC, name LIMIT 12")
    return total | {"rules": reglas, "techniques": tecnicas, "levels": niveles, "signals": senales, "classes": clases, "processes": procesos}
