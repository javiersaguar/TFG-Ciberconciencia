#!/usr/bin/env bash
set -euo pipefail
: "${D1_DIR:?}" "${D1_PROJECT:?}"
dc=(docker compose -p "$D1_PROJECT" -f demo/compose.d1.yaml)
ch=("${dc[@]}" exec -T warehouse clickhouse-client --user tfg --password tfg --multiquery)
for sql in infra/clickhouse/init/0[123]_*.sql detection/patterns/v2/*.sql; do
  "${ch[@]}" < "$sql"
done
echo 'CREATE TABLE tfg.campaigns_v2 AS tfg.campaigns' | "${ch[@]}"
.venv/bin/python -u -m pipeline.jobs.sink_clickhouse --brokers 127.0.0.1:${D1_BROKER_PORT:-19092} --ch-host 127.0.0.1 --ch-port ${D1_SQL_PORT:-18123} --batch-size 5000 --from-beginning --idle-exit 8 > "$D1_DIR/events.log" 2>&1
tail -5 "$D1_DIR/events.log"
