#!/usr/bin/env bash
# Ejecutar desde cualquier directorio en WSL. Ningún servicio de F6 se inicia o reinicia.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
export TZ=UTC PYTHONHASHSEED=0
unset COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_PROFILES TFG_SIGMA_PALABRAS_CLAVE
py=.venv/bin/python
test -x "$py"
test -s infra/flink/lib/flink-sql-connector-kafka-5.0.0-2.2.jar
"$py" -c 'import confluent_kafka, clickhouse_connect, neo4j, sigma'
mkdir -p data/demo
case "${1:-a}" in
  a) export D1_BROKER_PORT=19092 D1_SQL_PORT=18123 D1_GRAPH_PORT=17687 ;;
  b) export D1_BROKER_PORT=29093 D1_SQL_PORT=28123 D1_GRAPH_PORT=27687 ;;
  *) echo "Uso: bash demo/run_d1.sh [a|b]"; exit 2 ;;
esac
exec 9>"data/demo/d1-$D1_BROKER_PORT.lock"
flock -n 9 || { echo "Ya hay otra ejecución D1"; exit 1; }
D1_PROJECT="d1$(date -u +%Y%m%d%H%M%S)$(openssl rand -hex 4)"
D1_DIR="data/demo/$D1_PROJECT"
export D1_PROJECT D1_DIR
mkdir "$D1_DIR"
dc=(docker compose -p "$D1_PROJECT" -f demo/compose.d1.yaml)
echo "Sesión: $D1_DIR"
cleanup() {
  "${dc[@]}" down -v --timeout 12
}
trap cleanup EXIT
trap 'exit 130' INT TERM
{
  date -u -Iseconds
  git rev-parse HEAD
  git -C data/sigma rev-parse HEAD
  "$py" -V
  docker compose version
  sha256sum demo/*.py demo/*.sh demo/compose.d1.yaml infra/flink/lib/*.jar \
    infra/flink/jobs/v2/*.sql detection/patterns/v2/*.sql graph/datalog/*.dl \
    scoring/{score,factors}.py pipeline/jobs/*.py detection/{loader,evaluator}.py
} > "$D1_DIR/versions.txt"
"$py" -c 'import importlib.metadata as m; print(*sorted(d.name+"=="+d.version for d in m.distributions()), sep="\n")' > "$D1_DIR/dependencies.txt"
stage() {
  echo "$(date -u -Iseconds) Inicio $*" | tee -a "$D1_DIR/run.log"
  "$@" 2>&1 | tee -a "$D1_DIR/run.log"
  echo "$(date -u -Iseconds) Fin $*" | tee -a "$D1_DIR/run.log"
}
stage bash demo/ingest.sh
"${dc[@]}" images >> "$D1_DIR/versions.txt"
stage "$py" -m demo.clocks "$D1_DIR"
# El ZIP verificado sigue en data. La copia de trabajo ocupa 368 MiB por sesión.
unlink "$D1_DIR/day1.jsonl"
stage bash demo/prepare.sh
stage bash demo/correlate.sh
stage "$py" -m demo.report "$D1_DIR"
echo "Verificado: $D1_DIR/result.json"
