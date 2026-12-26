"""Crea el esquema idempotente antes de aceptar consultas en la API."""
from pathlib import Path
import re
import time
from urllib.request import urlopen

from tasks.common import warehouse


def main():
    for attempt in range(60):
        try:
            with urlopen("http://warehouse:8123/ping", timeout=2):
                break
        except OSError:
            if attempt == 59:
                raise
            time.sleep(2)
    client = warehouse()
    schemas = sorted(Path("infra/clickhouse/init").glob("*.sql"))
    schemas.append(Path("infra/clickhouse/views/v_red_lateral.sql"))
    schemas += sorted(Path("detection/patterns/v2").glob("*.sql"))
    for path in schemas:
        sql = re.sub(r"--[^\n]*", "", path.read_text())
        for statement in sql.split(";"):
            if statement.strip():
                client.command(statement.strip())
    client.command("CREATE TABLE IF NOT EXISTS tfg.campaigns_v2 AS tfg.campaigns")


if __name__ == "__main__":
    main()
