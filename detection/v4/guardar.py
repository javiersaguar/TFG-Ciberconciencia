"""Pasa a ClickHouse lo que publica la v4.

  python -m detection.v4.guardar alertas senales
  python -m detection.v4.guardar eventos
  python -m detection.v4.guardar campanas

Los eventos son muchos más. Aparte, no hacen esperar a las alertas.
"""
import argparse
import json
import signal

import clickhouse_connect
from confluent_kafka import Consumer, KafkaException

from detection.v4.servicio import ALERTAS, CAMPANAS, EVENTOS, GRUPO, SENALES
from pipeline.jobs import sink_alerts, sink_campaigns, sink_clickhouse

# Las filas son las de la v2. La posición se confirma después de guardar: si se repite un lote, ClickHouse quita lo repetido.
NUMERO = sink_clickhouse.COLUMNS.index("source_event_id")


def fila_de_evento(ocsf):
    """La columna es un número, y en Linux el tipo es un nombre, como SYSCALL. Queda en `raw`."""
    fila = sink_clickhouse.to_row(ocsf)
    if not isinstance(fila[NUMERO], int):
        fila[NUMERO] = 0
    return fila


DESTINOS = {
    "eventos": (EVENTOS, "events_v4", sink_clickhouse.COLUMNS, fila_de_evento),
    "alertas": (ALERTAS, "alerts_v4", sink_alerts.COLUMNS, sink_alerts.to_row),
    "senales": (SENALES, "signals_v4", sink_alerts.COLUMNS, sink_alerts.to_row),
    "campanas": (CAMPANAS, "campaigns_v4", sink_campaigns.COLUMNS, sink_campaigns.a_fila)}
LOTE, ESPERA = 2000, .5


def con_alerta(ch, filas):
    """Quita las campañas hechas solo de señales. Falla si la evidencia de alguna no está guardada todavía."""
    salen, uids = [], sink_campaigns.COLUMNS.index("related_event_uids")
    for fila in filas:
        def vistas(tabla):
            return {u for u, in ch.query(f"SELECT alert_id FROM {tabla} WHERE alert_id IN {{u:Array(String)}}",
                                         parameters={"u": fila[uids]}).result_rows}
        if vistas("alerts_v4"):
            salen.append(fila)
        elif faltan := set(fila[uids])-vistas("signals_v4"):
            raise RuntimeError(f"Campaña {fila[0]}: {len(faltan)} evidencias sin guardar")
        else:
            print(f"Campaña {fila[0]} ({fila[1]}): solo señales, no se abre", flush=True)
    return salen


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("que", nargs="+", choices=DESTINOS)
    parser.add_argument("--brokers", default="localhost:9092")
    parser.add_argument("--ch-host", default="127.0.0.1")
    parser.add_argument("--ch-port", type=int, default=8123)
    args = parser.parse_args()
    ch = clickhouse_connect.get_client(host=args.ch_host, port=args.ch_port, username="tfg", password="tfg", database="tfg")
    consumidor = Consumer({"bootstrap.servers": args.brokers, "group.id": f"{GRUPO}-{'-'.join(sorted(args.que))}",
                           "enable.auto.commit": False, "auto.offset.reset": "earliest"})
    destinos, seguir = {DESTINOS[q][0]: DESTINOS[q][1:] for q in args.que}, True
    consumidor.subscribe(list(destinos))

    def parar(*_):
        nonlocal seguir
        seguir = False
    signal.signal(signal.SIGINT, parar)
    signal.signal(signal.SIGTERM, parar)
    while seguir:
        if not (lote := consumidor.consume(LOTE, ESPERA)):
            continue
        filas = {}
        for m in lote:
            if m.error():
                raise KafkaException(m.error())
            filas.setdefault(m.topic(), []).append(destinos[m.topic()][2](json.loads(m.value())))
        for tema, nuevas in filas.items():
            tabla, columnas, _ = destinos[tema]
            if tema == CAMPANAS:
                nuevas = con_alerta(ch, nuevas)
            if nuevas:
                ch.insert(tabla, nuevas, column_names=columnas)
        consumidor.commit(asynchronous=False)
    consumidor.close()


if __name__ == "__main__":
    main()
