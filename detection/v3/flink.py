"""Extensiones de Flink v3 sobre las nueve fuentes SQL de v2, que permanecen congeladas."""
import base64
import hashlib
import json
from pathlib import Path

from pipeline.jobs.sink_campaigns import validar

BASE = Path("infra/flink/jobs/v2")
PAGE = 512 * 1024
LIMIT = 128
TOPIC = "det.campaigns.v3.pages"


def replace_once(sql, old, new):
    if sql.count(old) != 1:
        raise ValueError(f"No se reconoce la plantilla SQL {old}")
    return sql.replace(old, new)


def init_sql(pattern):
    sql = (BASE/(pattern+"_comun.sql")).read_text()
    sql = replace_once(sql, "'topic' = 'det.campaigns'", f"'topic' = '{TOPIC}'")
    if pattern != "p1":
        return sql
    # El conteo se hace sobre toda la campaña, sin quitar evidencias ni cambiar sus tiempos.
    sql = replace_once(sql, "alert_id, rule_title, rule_level, tipo,",
                       "alert_id, rule_id, event_hash, rule_title, rule_level, tipo,")
    sql = replace_once(sql, "           alert_id,\n           rule_title,",
                       "           alert_id, rule_id, event_hash,\n           rule_title,")
    sql = replace_once(sql, "f.alert_id, f.\x60time\x60 AS t_ms,",
                       "f.alert_id, a.rule_id, a.event_hash, f.\x60time\x60 AS t_ms,")
    sql = replace_once(sql, "WHERE f.\x60time\x60 BETWEEN c.inicio AND c.fin;",
                       "JOIN alertas_unicas AS a ON a.alert_id = f.alert_id AND a.dataset = f.dataset\n"
                       "WHERE f.\x60time\x60 BETWEEN c.inicio AND c.fin;")
    return replace_once(sql, "FROM evidencia_p1\nGROUP BY dataset, host, campana;",
                        """FROM evidencia_p1
GROUP BY dataset, host, campana
HAVING COUNT(DISTINCT rule_id) >= 2 AND COUNT(DISTINCT event_hash) >= 2
   AND (SUM(lsass) + SUM(fich) + SUM(limp)) > 0;""")


def pages(view):
    # La última página no se trunca. Si supera el contrato, el emisor o el lector fallan.
    indices = ",".join(map(str, range(LIMIT)))
    return f"""SELECT clave,
      CONCAT('Z3|', firma, '|', CAST(n AS STRING), '|',
             CAST(CAST(CEIL(CHAR_LENGTH(b) / {PAGE}.0) AS INT) AS STRING), '|',
             CASE WHEN n = {LIMIT-1} THEN SUBSTRING(b FROM 1+n*{PAGE})
                  ELSE SUBSTRING(b FROM 1+n*{PAGE} FOR {PAGE}) END)
    FROM (SELECT clave, LOWER(SHA2(documento, 256)) AS firma, TO_BASE64(documento) AS b FROM {view})
    CROSS JOIN UNNEST(ARRAY[{indices}]) AS ix(n)
    WHERE n*{PAGE} < CHAR_LENGTH(b);"""


def job_sql(step):
    sql = (BASE/(step+".sql")).read_text()
    if step.endswith("_emision"):
        view = "documentos_"+step[:2]
        return replace_once(sql, f"SELECT clave, documento FROM {view};", pages(view))
    return sql


def assemble(messages):
    """Lectura acotada al final del lote. Un lote incompleto nunca produce salida parcial."""
    groups = {}
    for message in messages:
        magic, digest, part, total, body = message.split(b"|", 4)
        i, count = int(part), int(total)
        if (magic != b"Z3" or not 0 <= i < count <= LIMIT or not 0 < len(body) <= PAGE
                or (i < count-1 and len(body) != PAGE)):
            raise ValueError("Página fuera de contrato")
        size, slots = groups.setdefault(digest, (count, {}))
        if i in slots or count != size:
            raise ValueError("Páginas repetidas o incompatibles")
        slots[i] = body
    docs = []
    for digest, (size, slots) in sorted(groups.items()):
        if len(slots) != size:
            raise ValueError("Campaña incompleta")
        raw = base64.b64decode(b"".join(slots[i] for i in range(size)), validate=True)
        if hashlib.sha256(raw).hexdigest().encode() != digest:
            raise ValueError("Integridad de campaña")
        docs.append(validar(json.loads(raw)))
    return docs
