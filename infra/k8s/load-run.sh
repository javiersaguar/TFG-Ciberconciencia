# Se carga desde load.sh después de validar la identidad de zenit-load.
source infra/k8s/replay.sh

volume_kib() {
  local data attempt partial tracked error="$run/du-last.log"
  for attempt in 1 2 3 4 5; do
    if data=$(k exec "deploy/$1" -- du -sk "$2" 2> "$error") && [[ $data =~ ^([0-9]+)[[:space:]] ]]; then
      echo "${BASH_REMATCH[1]}"
      return 0
    fi
    cat "$error" >> "$run/du.log"
    # El directorio de una parte puede desaparecer mientras du recorre el almacén.
    # Exigir un total físico y contrastarlo con el catálogo, incluidas partes inactivas.
    if [[ $1 == warehouse && $data =~ ^([0-9]+)[[:space:]]+/var/lib/clickhouse$ ]]; then
      partial=${BASH_REMATCH[1]}
      if grep -q '^du: cannot access ' "$error" &&
          ! grep -Evq "^du: cannot access '/var/lib/clickhouse/store/.+': No such file or directory$|^command terminated with exit code 1$" "$error" &&
          tracked=$(k exec deploy/warehouse -- clickhouse-client --user tfg --password tfg \
            --query 'SELECT intDiv(sum(bytes_on_disk)+1023,1024) FROM system.parts') &&
          [[ $tracked =~ ^[0-9]+$ ]]; then
        echo "$partial $tracked" >> "$run/du-catalog.tsv"
        echo "$(( partial > tracked ? partial : tracked ))"
        return 0
      fi
    fi
    sleep 1
  done
  echo "No se pudo medir $1 tras cinco intentos." >&2
  return 1
}

storage() {
  local broker warehouse free
  broker=$(volume_kib redpanda /var/lib/redpanda/data)
  warehouse=$(volume_kib warehouse /var/lib/clickhouse)
  free=$(docker exec "$node" df -k /var/local | awk 'NR==2 {print $4}')
  printf '%s %s %s\n' "$broker" "$warehouse" "$free" | tee "$run/$1.kib"
}

node_sample() {
  docker exec "$node" sh -ec '
    cd /sys/fs/cgroup
    read -r sec rest < /proc/uptime
    read -r tag cpu < cpu.stat
    read -r memory < memory.current
    echo "$sec $cpu $memory" "$(grep "^anon " memory.stat | cut -d" " -f2)"
  ' >> "$run/node.tsv"
}

wait_stream() {
  local jobs free elapsed start=$SECONDS end=0 ticks=0
  while true; do
    if [[ $long == yes ]]; then node_sample || return 1; fi
    jobs=$(k get jobs -o 'jsonpath={range .items[*]}{.metadata.name}{" "}{.status.conditions[?(@.status=="True")].type}{"\n"}{end}') || return 1
    if grep -Eq 'Failed|FailureTarget' <<< "$jobs"; then
      echo "$jobs" >&2
      return 1
    fi
    if [[ $(grep -c 'Complete$' <<< "$jobs") == "$job_count" ]]; then return 0; fi
    if [[ $end == 0 ]] && grep -q '^emit .*Complete$' <<< "$jobs"; then end=$SECONDS; fi
    elapsed=$((SECONDS-start))
    if (( (end > 0 && SECONDS-end > max_drain) || elapsed > max_time )); then
      echo 'Se ha agotado el tiempo del ensayo.' >&2
      return 1
    fi
    if (( ticks % 6 == 0 )); then
      free=$(docker exec "$node" df -k /var/local | awk 'NR==2 {print $4}') || return 1
      if [[ $long == yes ]] && (( ticks % 12 == 0 )); then
        local used_rp used_ch
        used_rp=$(volume_kib redpanda /var/lib/redpanda/data) || return 1
        used_ch=$(volume_kib warehouse /var/lib/clickhouse) || return 1
        echo "$elapsed $used_rp $used_ch $free" >> "$run/disk.tsv"
        if (( used_rp > cap_rp || used_ch > cap_ch )); then
          echo 'Se ha excedido el espacio reservado para la corrida.' >&2
          return 1
        fi
      fi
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
    if [[ $mode == transport && $job != emit ]]; then continue; fi
    k logs -l "job-name=$job" --tail=-1 --prefix --max-log-requests=6 > "$run/$job.log" 2>&1 || true
    if [[ $(k get job "$job" -o jsonpath='{.status.active}') -gt 0 ]]; then
      k patch job "$job" --type merge -p '{"spec":{"suspend":true}}'
    fi
  done
}

install_load() {
  local scenario=$1 id=$2 pilot=$3 long=no max_drain=1200 max_time=1800 cap_rp cap_ch
  local free job_count=7
  if [[ $mode == transport ]]; then
    [[ $scenario =~ ^(double|quad|copies)$ ]] || exit 2
    job_count=2
  fi
  local valid='^[a-z0-9]([a-z0-9-]{0,29}[a-z0-9])?$'
  [[ $scenario =~ ^(pilot|mixed|control|adjust|apt|background|h6|h7|double|quad|copies)$ && $id =~ $valid && $pilot =~ $valid ]] || {
    echo 'Escenario o identificador inválido.' >&2
    exit 2
  }
  ns="e52-$id"
  run="$dir/$id"
  mkdir "$run"
  free=$(docker exec "$node" df -k /var/local | awk 'NR==2 {print $4}')
  if [[ $scenario =~ ^(pilot|mixed|control)$ ]]; then
    python3 infra/k8s/size.py "$scenario" "$dir/$pilot" "$free" > "$run/size.json"
  else
    long=yes
    python3 -m infra.k8s.matrix "$scenario" "$dir/$pilot" "$free" "$mode" > "$run/size.json"
    read -r max_time max_drain cap_rp cap_ch < <(python3 - "$run/size.json" <<'PYTHON'
import json, sys
d = json.load(open(sys.argv[1]))
print(d["load"]["deadline"], d["load"]["drain"],
      *(int(d["services"][s]["size"][:-2])*2**20 for s in ("redpanda", "warehouse")))
PYTHON
    )
    git rev-parse HEAD > "$run/base"
    git ls-files -co --exclude-standard infra/k8s eval/load | LC_ALL=C sort | xargs sha256sum > "$run/files.sha256"
  fi
  k create namespace "$ns" -o jsonpath='{.metadata.uid}' > "$run/uid"
  helm install zenit "$chart" -n "$ns" --wait --timeout 5m \
    -f infra/k8s/values-load.yaml -f "$run/size.json" --set-string load.scenario="$scenario"
  start_job prepare
  wait_job prepare
  storage before
  if [[ $mode != transport ]]; then
    for job in observe normalize detector sink-events sink-alerts; do start_job "$job"; done
  fi
  # El emisor comprueba las nueve marcas de preparación antes del primer envío.
  start_job emit
  if ! wait_stream; then
    stop_stream
    exit 1
  fi
  storage drained
  if [[ $mode != transport ]]; then k logs job/observe > "$run/samples.log"; fi
  k logs job/emit > "$run/emit.log"
  echo "$(date -u -Iseconds) Drenado"
}

finish_load() {
  local scenario=$1 id=$2 step log start
  ns="e52-$id"
  run="$dir/$id"
  if [[ $mode == transport ]]; then
    storage after
    python3 -m infra.k8s.matrix transport "$run" > "$run/report.tmp"
    mv "$run/report.tmp" "$run/report.json"
    return
  fi
  if [[ $scenario != pilot && $scenario != adjust ]]; then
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
  python3 -m infra.k8s.size report "$run" > "$run/report.tmp"
  mv "$run/report.tmp" "$run/report.json"
  echo "$(date -u -Iseconds) Informe en $run/report.json"
}
