#!/usr/bin/env bash
# Construye solo las imágenes auxiliares de la comparación. El detector no se recompila.
set -euo pipefail
cd "$(dirname "$0")/../../../.."
umask 077
rev=93de01cbbad1f95cb9efc17306d1438c31fa6d6a
dir="$PWD/data/e53d"
mkdir -p "$dir"
ctx=$(mktemp -d "$dir/build-XXXXXXXX")
trap 'rm -rf -- "$ctx"' EXIT
[[ $(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' zenit-e53/detector:f48c890) == f48c890329c3922fdaf76353946c1f10b785d9fc ]]
git archive "$rev" infra/clickhouse/init infra/clickhouse/views/v_red_lateral.sql infra/flink/jobs/v2 | tar -xf - -C "$ctx"
mkdir -p "$ctx/eval/load"
cp eval/load/*.py "$ctx/eval/load/"
cp infra/k8s/e53/compare/Dockerfile "$ctx"
chmod -R a+rX "$ctx/infra" "$ctx/eval"
docker build -q -t zenit-e53/compare:v1 "$ctx"
mkdir "$ctx/sql"
docker run --rm --network none --user "$(id -u):$(id -g)" -v "$ctx/sql:/sql" zenit-e53/compare:v1 detection.v4.correlacion /sql
mkdir -p "$dir/sql"
cp "$ctx"/sql/*.sql "$dir/sql/"
warehouse=clickhouse/clickhouse-server@sha256:b627d7a9bc0e0c1bac26cdbe9d2fc6316faa29c5d8a174f28f5abd57d0fa6ba2
docker image inspect "$warehouse" >/dev/null 2>&1 || docker pull "$warehouse"
docker tag "$warehouse" zenit-e53/warehouse:v1
if [[ ${1:-} == full ]]; then
  jar=flink-sql-connector-kafka-5.0.0-2.2.jar
  if [[ -s ${ZENIT_KAFKA_JAR:-} ]]; then
    cp "$ZENIT_KAFKA_JAR" "$ctx/$jar"
  else
    curl -fsSL "https://repo.maven.apache.org/maven2/org/apache/flink/flink-sql-connector-kafka/5.0.0-2.2/$jar" -o "$ctx/$jar"
  fi
  echo "5605c691d11a501382c383fecba37a7a552467da5ab7ba904ef5d6f3d62c5616  $ctx/$jar" | sha256sum -c -
  docker build -q -t zenit-e53/flink:v1 -f - "$ctx" <<EOF
FROM apache/flink@sha256:5e4ea98e0da116cba49f485db61060f785f47f330ae80bc5bc43658a51781835
COPY $jar /opt/flink/lib/$jar
EOF
fi
