#!/usr/bin/env bash
# Se carga desde lab.sh tras comprobar la identidad del clúster.
start_job() {
  echo "$(date -u -Iseconds) $1"
  k patch job "$1" --type merge -p '{"spec":{"suspend":false}}'
}

wait_job() {
  local state
  for ((i=0;i<650;i++)); do
    state=$(k get job "$1" -o 'jsonpath={.status.conditions[?(@.status=="True")].type}')
    if [[ $state == *Complete* ]]; then return 0; fi
    if [[ $state == *Failed* ]]; then break; fi
    sleep 3
  done
  k get pods -l "job-name=$1"
  k logs -l "job-name=$1" --max-log-requests=6 --tail=20 --prefix
  return 1
}

run_pipeline() {
  wait_job seed
  start_job normalize
  wait_job normalize
  start_job detector
  start_job sink-events
  wait_job detector
  wait_job sink-events
  start_job sink-alerts
  wait_job sink-alerts
  local step log
  for step in p1_06_flujo p1_08_emision p2_02_flujo p2_04_emision p3_01_flujo p3_03_emision; do
    log="data/e5/$step.log"
    echo "$(date -u -Iseconds) $step"
    if ! timeout 300 kubectl --context kind-zenit-e5 -n zenit exec deploy/flink-jobmanager -- ./bin/sql-client.sh \
      -i "/opt/zenit/${step%%_*}_comun.sql" -f "/opt/zenit/$step.sql" > "$log" 2>&1 ||
      grep -Eq '\[ERROR\]|Could not execute SQL' "$log" ||
      ! grep -q 'Complete execution of the SQL update statement' "$log"; then
      tail -30 "$log"
      return 1
    fi
  done
  start_job sink-campaigns
  wait_job sink-campaigns
}

replay() {
  # El bloqueo también funciona si dos terminales arrancan a la vez.
  k create configmap replay-started --from-literal=scenario=apt29-day1
  start_job seed
  run_pipeline
  k create job --from=cronjob/dagster dagster-first
  wait_job dagster-first
  k patch cronjob dagster --type merge -p '{"spec":{"suspend":false}}'
}
