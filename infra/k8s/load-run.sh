# Se carga desde load.sh después de validar la identidad de zenit-load.
source infra/k8s/replay.sh

storage() {
  local broker warehouse free
  broker=$(k exec deploy/redpanda -- du -sk /var/lib/redpanda/data | awk '{print $1}')
  warehouse=$(k exec deploy/warehouse -- du -sk /var/lib/clickhouse | awk '{print $1}')
  free=$(docker exec "$node" df -k /var/local | awk 'NR==2 {print $4}')
  printf '%s %s %s\n' "$broker" "$warehouse" "$free" | tee "$run/$1.kib"
}

wait_stream() {
  local jobs free elapsed start=$SECONDS end=0 ticks=0
  while true; do
    jobs=$(k get jobs -o 'jsonpath={range .items[*]}{.metadata.name}{" "}{.status.conditions[?(@.status=="True")].type}{"\n"}{end}') || return 1
    if grep -Eq 'Failed|FailureTarget' <<< "$jobs"; then
      echo "$jobs" >&2
      return 1
    fi
    if [[ $(grep -c 'Complete$' <<< "$jobs") == 7 ]]; then return 0; fi
    if [[ $end == 0 ]] && grep -q '^emit .*Complete$' <<< "$jobs"; then end=$SECONDS; fi
    elapsed=$((SECONDS-start))
    if (( (end > 0 && SECONDS-end > 1200) || elapsed > 1800 )); then
      echo 'Se ha agotado el tiempo del ensayo.' >&2
      return 1
    fi
    if (( ticks % 6 == 0 )); then
      free=$(docker exec "$node" df -k /var/local | awk 'NR==2 {print $4}') || return 1
      if (( free < 10*1024*1024 )); then
        echo 'Menos de 10 GiB libres en el nodo.' >&2
        return 1
      fi
    fi
    ticks=$((ticks+1))
    sleep 5
  done
}

stop_stream() {
  # Conservar registros y volúmenes del intento fallido. Solo se suspenden los trabajos en curso.
  k get jobs,pods > "$run/incomplete.log"
  for job in emit normalize detector sink-events sink-alerts observe; do
    k logs -l "job-name=$job" --tail=-1 --prefix --max-log-requests=6 > "$run/$job.log" 2>&1 || true
    if [[ $(k get job "$job" -o jsonpath='{.status.active}') -gt 0 ]]; then
      k patch job "$job" --type merge -p '{"spec":{"suspend":true}}'
    fi
  done
}

install_load() {
  local scenario=$1 id=$2 pilot=$3
  local valid='^[a-z0-9]([a-z0-9-]{0,29}[a-z0-9])?$'
  [[ $scenario =~ ^(pilot|mixed|control)$ && $id =~ $valid && $pilot =~ $valid ]] || {
    echo 'Escenario o identificador inválido.' >&2
    exit 2
  }
  ns="e52-$id"
  run="$dir/$id"
  mkdir "$run"
  python3 infra/k8s/size.py "$scenario" "$dir/$pilot" \
    "$(docker exec "$node" df -k /var/local | awk 'NR==2 {print $4}')" > "$run/size.json"
  k create namespace "$ns"
  helm install zenit "$chart" -n "$ns" --wait --timeout 5m \
    -f infra/k8s/values-load.yaml -f "$run/size.json" --set-string load.scenario="$scenario"
  start_job prepare
  wait_job prepare
  storage before
  for job in observe normalize detector sink-events sink-alerts; do start_job "$job"; done
  # El emisor comprueba las nueve marcas de preparación antes del primer envío.
  start_job emit
  if ! wait_stream; then
    stop_stream
    exit 1
  fi
  storage drained
  k logs job/observe > "$run/samples.log"
  k logs job/emit > "$run/emit.log"
  echo "$(date -u -Iseconds) Drenado"
}

finish_load() {
  local scenario=$1 id=$2 step log start
  ns="e52-$id"
  run="$dir/$id"
  if [[ $scenario != pilot ]]; then
    for step in p1_06_flujo p1_08_emision p2_02_flujo p2_04_emision p3_01_flujo p3_03_emision; do
      log="$run/$step.log"
      start=$(date +%s%3N)
      echo "$(date -u -Iseconds) $step"
      if ! timeout 300 kubectl --context kind-zenit-load -n "$ns" exec deploy/flink-jobmanager -- ./bin/sql-client.sh \
        -i "/opt/zenit/${step%%_*}_comun.sql" -f "/opt/zenit/$step.sql" > "$log" 2>&1 ||
        grep -Eq '\[ERROR\]|Could not execute SQL' "$log" ||
        ! grep -q 'Complete execution of the SQL update statement' "$log"; then
        tail -30 "$log"
        return 1
      fi
      echo "$step $(( $(date +%s%3N) - start ))" >> "$run/sql.ms"
    done
  fi
  start_job sink-campaigns
  wait_job sink-campaigns
  start_job audit
  wait_job audit
  k logs job/audit > "$run/audit.log"
  storage after
  python3 infra/k8s/size.py report "$run" > "$run/report.json"
  echo "$(date -u -Iseconds) Informe en $run/report.json"
}
