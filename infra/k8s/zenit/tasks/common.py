"""Contrato del lote E5.1."""
import clickhouse_connect

BROKER = "redpanda:29092"
TOPICS = {
    "raw.host.windows": 3, "norm.events": 6, "det.alerts": 3,
    "dlq.normalize": 1, "dlq.detect": 1, "det.campaigns": 3,
    "det.p1_flujo": 3, "det.p2_flujo": 3, "det.p3_flujo": 3,
}


def warehouse():
    return clickhouse_connect.get_client(host="warehouse", username="tfg", password="tfg", database="tfg")
