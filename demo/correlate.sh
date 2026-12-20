#!/usr/bin/env bash
# Los lectores son acotados. Sellar cada entrada antes de ejecutar el paso siguiente.
set -euo pipefail
: "${D1_DIR:?}" "${D1_PROJECT:?}"
dc=(docker compose -p "$D1_PROJECT" -f demo/compose.d1.yaml)
opts=(--brokers 127.0.0.1:${D1_BROKER_PORT:-19092} --ch-host 127.0.0.1 --ch-port ${D1_SQL_PORT:-18123} --from-beginning --idle-exit 8)
.venv/bin/python -u -m pipeline.jobs.sink_alerts "${opts[@]}" > "$D1_DIR/alerts.log" 2>&1
tail -4 "$D1_DIR/alerts.log"
for step in p1_06_flujo p1_08_emision p2_02_flujo p2_04_emision p3_01_flujo p3_03_emision; do
  log="$D1_DIR/$step.log"
  echo "$(date -u -Iseconds) $step"
  timeout 300 "${dc[@]}" exec -T flink-jobmanager ./bin/sql-client.sh \
    -i "/opt/d1/${step%%_*}_comun.sql" -f "/opt/d1/$step.sql" > "$log" 2>&1
  if grep -Eq '\[ERROR\]|Could not execute SQL' "$log" || ! grep -q 'Complete execution of the SQL update statement' "$log"; then
    tail -30 "$log"
    exit 1
  fi
  date -u -Iseconds > "$D1_DIR/$step.end"
done
.venv/bin/python -u -m pipeline.jobs.sink_campaigns "${opts[@]}" --tabla campaigns_v2 > "$D1_DIR/campaigns.log" 2>&1
tail -4 "$D1_DIR/campaigns.log"
