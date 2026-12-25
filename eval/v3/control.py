"""Control positivo del transporte paginado. No se incluyen sus eventos en las mediciones."""
import json
import os
import secrets

from detection.v3.engine import finding
from detection.v3.flink import TOPIC, init_sql, pages
from detection.v3.lab import broker, read, sql
from eval.metrics import check
from eval.reserve.adapter import content, emit
from eval.v3.reference import ROOT


def control(port):
    os.umask(0o077)
    folder = ROOT/("control"+secrets.token_hex(4))
    seed = [dict(alert_id=str(i)*40, rule_title="control", time=i,
                 attack=dict(technique_ids=[tech])) for i, tech in enumerate(("T1016", "T1082", "T1033"), 1)]
    doc = finding("control", "lab", seed)
    doc["message"] = "ZZTESTZZ"
    base = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    prefix, suffix = base.split("ZZTESTZZ")
    doc["message"] = "ñ"*1700000
    statement = f"""CREATE TEMPORARY VIEW control_doc AS
SELECT CAST('lab' AS STRING) AS clave,
       CONCAT('{prefix}', REPEAT('ñ', 1700000), '{suffix}') AS documento;
INSERT INTO det_campaigns
""" + pages("control_doc")
    with broker(folder, port) as (dc, host):
        sql(dc, folder, "control", init_sql("p1"), statement)
        counts, result, largest = read(host, "v3")
    check("reconstrucción", result == [doc], True)
    check("productor", largest < 1048576, True)
    summary = dict(pages=counts[TOPIC], largest=largest, identical=True,
                   bytes=len(base.replace("ZZTESTZZ", doc["message"]).encode()))
    print(summary)
    emit(folder/"control.json", content(summary))
    return folder


if __name__ == "__main__":
    print(control(49239))
