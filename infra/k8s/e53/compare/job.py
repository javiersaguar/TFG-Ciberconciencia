"""Adaptador del ensayo de la v4. Se monta en el espacio de nombres de la comparación."""
from contextlib import redirect_stdout
from io import StringIO
import json
import sys

from confluent_kafka.admin import AdminClient
from detection.v4.servicio import MEMORIA
from ensayo import ensayo
from ensayo.comun import PERFILES, SIN_APT, huella
from eval.load.common import require
from tasks.common import BROKER, TOPICS, warehouse

PERFILES["pilot"] = ("mixed", 6, 13, 600, 10, 1)
PERFILES["reference"] = ("control", 6, 13, 600, 2100, 2)
SIN_APT.add("pilot")


def prepare():
    ensayo.preparar()
    meta = AdminClient({"bootstrap.servers": BROKER}).list_topics(timeout=15).topics
    for topic in (ensayo.ENTRADA, MEMORIA):
        require(not meta[topic].error and len(meta[topic].partitions) == TOPICS[ensayo.ENTRADA], topic)


def check(profile):
    # La revisión fijada comprueba la relectura, los rechazos, ClickHouse y las huellas de APT29.
    out = StringIO()
    with redirect_stdout(out):
        ensayo.comprobar(profile)
    result = json.loads(out.getvalue())
    client = warehouse()
    result["readback"] = ensayo.notas(client)["releido"]["partition_sha256"]
    result["identities"] = {}
    for table in ("alerts_v4", "signals_v4"):
        rows = client.query(f"SELECT dataset_id, alert_id FROM {table} FINAL").result_rows
        result["identities"][table] = huella(rows)
    print(json.dumps(result))


if __name__ == "__main__":
    action, *args = sys.argv[1:]
    {"preparar": prepare, "observar": ensayo.observar, "emitir": ensayo.emitir, "comprobar": check}[action](*args)
