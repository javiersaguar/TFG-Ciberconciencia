#!/usr/bin/env bash
# Laboratorio E5.1. Nunca usa el contexto actual del usuario.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
dir="$PWD/data/e5"
chart=infra/k8s/zenit
node=zenit-e5-control-plane
mkdir -p "$dir"
export PATH="$dir/bin:$PATH" KUBECONFIG="$dir/kubeconfig"
export HELM_CONFIG_HOME="$dir/helm" HELM_CACHE_HOME="$dir/cache" HELM_DATA_HOME="$dir/helm-data"
unset HELM_KUBEAPISERVER HELM_KUBEASUSER HELM_KUBEASGROUPS HELM_KUBETOKEN HELM_KUBECAFILE
export HELM_KUBECONTEXT=kind-zenit-e5
source infra/k8s/replay.sh

k() {
  kubectl --context kind-zenit-e5 --namespace zenit "$@"
}

identity() {
  docker inspect --format '{{.Id}}' "$node"
  k get namespace kube-system -o jsonpath='{.metadata.uid}'
}

check_cluster() {
  test -s "$dir/identity" && test -s "$KUBECONFIG" &&
    [[ $(identity) == "$(cat "$dir/identity")" ]] || {
    echo "No coincide el clúster privado de E5. Operación cancelada." >&2
    exit 1
  }
}

base_image() {
  local source="$1@sha256:$2" target="zenit-e5/$3:v1"
  docker image inspect "$source" >/dev/null 2>&1 || docker pull "$source"
  docker tag "$source" "$target"
}

build() {
  bash infra/k8s/inputs.sh
  base_image redpandadata/redpanda 218469e5d088757bb2c3ff4c5e272f7eebdc4e94c933e6e15aff10b845cbcd07 redpanda
  base_image clickhouse/clickhouse-server b627d7a9bc0e0c1bac26cdbe9d2fc6316faa29c5d8a174f28f5abd57d0fa6ba2 warehouse
  base_image neo4j c7d25c0eeebfe125718d58b72ed5d663c85d0479047733845eb2237c67ce8069 neo4j
  base_image apache/flink 5e4ea98e0da116cba49f485db61060f785f47f330ae80bc5bc43658a51781835 flink-base
  if ! docker image inspect tfg/dagster:1.13.30 >/dev/null 2>&1; then
    docker image inspect tfg/souffle:2.5 >/dev/null 2>&1 || docker build -t tfg/souffle:2.5 infra/souffle
    docker build -t tfg/dagster:1.13.30 infra/dagster
  fi
  docker build -t zenit-e5/app:v1 -f infra/k8s/Dockerfile .
  docker build -t zenit-e5/flink:v1 -f infra/k8s/Flinkfile .
  docker build -t zenit-e5/portal:v1 frontend/
}

install_chart() {
  local image
  # La caché de Docker puede contener solo la variante amd64 de una imagen multiplataforma.
  for image in zenit-e5/redpanda:v1 zenit-e5/warehouse:v1 zenit-e5/neo4j:v1 \
      zenit-e5/app:v1 zenit-e5/flink:v1 zenit-e5/portal:v1; do
    docker image save --platform linux/amd64 "$image" |
      docker exec -i "$node" ctr -n k8s.io images import --platform linux/amd64 -
  done
  helm install zenit "$chart" -n zenit --create-namespace --wait --timeout 5m
}

up() {
  if docker inspect "$node" >/dev/null 2>&1 || [[ -e "$dir/identity" ]]; then
    echo "Ya existe un laboratorio. Usa status para inspeccionarlo." >&2
    exit 1
  fi
  bash infra/k8s/tools.sh
  helm lint "$chart"
  build
  kind create cluster --name zenit-e5 --kubeconfig "$KUBECONFIG" --wait 120s \
    --image kindest/node:v1.34.0@sha256:7416a61b42b1662ca6ca89f02028ac133a309a2a30ba309614e8ec94d976dc5a
  identity > "$dir/identity"
  check_cluster
  install_chart
}

verify() {
  k wait job/dagster-first --for=condition=complete --timeout=10s
  k wait --for=condition=available deployment --all --timeout=60s
  k exec deploy/api -c api -- python -m tasks.verify | tee "$dir/result.json.part"
  mv "$dir/result.json.part" "$dir/result.json"
}

case ${1:-help} in
  build) build ;;
  up) up ;;
  run) up; replay; verify ;;
  replay) check_cluster; replay; verify ;;
  verify) check_cluster; verify ;;
  status) check_cluster; k get pods,jobs,cronjobs,pvc ;;
  portal) check_cluster; exec kubectl --context kind-zenit-e5 -n zenit port-forward --address 127.0.0.1 service/portal 18080:8080 ;;
  down)
    check_cluster
    kind delete cluster --name zenit-e5 --kubeconfig "$KUBECONFIG"
    rm -f "$dir/identity"
    ;;
  *) echo "Uso: bash infra/k8s/lab.sh {run|build|up|replay|verify|portal|status|down}"; exit 2 ;;
esac
