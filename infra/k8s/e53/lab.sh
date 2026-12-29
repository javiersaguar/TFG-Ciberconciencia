#!/usr/bin/env bash
# Laboratorio E5.3 aislado, sin acceso a los nodos zenit-e5 y zenit-load.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../../.."
dir="$PWD/data/e53"
name=zenit-scale
case "${1:-}" in
  up-endurance|operator-endurance|down-endurance)
    dir="$PWD/data/e54/lab"
    name=zenit-e54 ;;
esac
mkdir -p "$dir"
export PATH="$PWD/data/e5/bin:$PATH" KUBECONFIG="$dir/config" HELM_KUBECONTEXT="kind-$name"
export HELM_CACHE_HOME="$dir/cache" HELM_CONFIG_HOME="$dir/helm" HELM_DATA_HOME="$dir/helm-data"
unset HELM_KUBEAPISERVER HELM_KUBETOKEN HELM_KUBECAFILE HELM_KUBEINSECURE_SKIP_TLS_VERIFY
export KIND_EXPERIMENTAL_PROVIDER=docker
node=$name-control-plane
chart=infra/k8s/e53/chart
package="$dir/keda.tgz"
ns=e53-system
k() { kubectl --context "$HELM_KUBECONTEXT" -n "$ns" --request-timeout=12s "$@"; }
identity() {
  docker inspect -f '{{.Id}}' "$node"
  k get namespace kube-system -o jsonpath='{.metadata.uid}'
}
guard() {
  test -s "$KUBECONFIG" && test -s "$dir/identity" &&
    [[ $(identity) == "$(cat "$dir/identity")" ]] || { echo "Identidad de $name incorrecta" >&2; exit 1; }
}
package_check() {
  echo "8c0eecd5e6f719a9378e903ee1d9bc54faf95ecba6c78985a61bba0a1f5e5729  $package" | sha256sum -c -
}
images=(redpandadata/redpanda:v25.2.1 ghcr.io/kedacore/keda:2.18.3
        ghcr.io/kedacore/keda-metrics-apiserver:2.18.3 ghcr.io/kedacore/keda-admission-webhooks:2.18.3)
digests=(218469e5d088757bb2c3ff4c5e272f7eebdc4e94c933e6e15aff10b845cbcd07
         ca8aacc2041052eb369f97c36399bcd8406431f81f3e77e9ce6051de5ae3e953
         aab4329f6a6f5d773e75c3c41c407c32230fe2751632f51d3ef07dc4edb4bbf9
         801eb84be82e32775d7b9793e7e475f75d5d8cd7d9e98fbe90022b603cff88a5)
assets() {
  if [[ ! -s "$package" ]]; then
    curl -fsSL --max-time 30 https://kedacore.github.io/charts/keda-2.18.3.tgz -o "$package.tmp"
    mv "$package.tmp" "$package"
  fi
  package_check
  for i in "${!images[@]}"; do
    img=${images[$i]}
    if ! docker image inspect "$img" >/dev/null 2>&1; then docker pull "$img"; fi
    docker image inspect -f '{{json .RepoDigests}}' "$img" | grep -q "sha256:${digests[$i]}" ||
      { echo "Huella inesperada de $img" >&2; exit 1; }
  done
}
up() {
  if [[ -e "$dir/identity" || -e "$KUBECONFIG" ]] || docker inspect "$node" >/dev/null 2>&1; then
    echo "Ya hay un laboratorio $name o restos locales. No se reutiliza." >&2; exit 1
  fi
  assets
  local detector=zenit-e53/detector:f48c890
  [[ $(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$detector") == \
     f48c890329c3922fdaf76353946c1f10b785d9fc ]] || { echo "Reconstruye la imagen de la v4" >&2; exit 1; }
  docker image inspect -f '{{.Id}}' "$detector" > "$dir/detector.id"
  local -a config=()
  if [[ $# -gt 0 ]]; then
    # E5.3d monta las series ya preparadas de E5.2 en modo de solo lectura.
    local input
    input=$(realpath -e "${ZENIT_SERIES_DIR:-/mnt/d/TFG-datos/external/comiset/e52/ready-a}")
    python3 - "$input" "$name" > "$dir/kind.json" <<'PYCONFIG'
import json, sys
from pathlib import Path
folder = Path(sys.argv[1])
if not (folder / "manifest.json").is_file():
    sys.exit("Falta el manifiesto de E5.2")
mount = {"hostPath": str(folder), "containerPath": "/zenit-input", "readOnly": True}
nodes = [{"role": "control-plane", "extraMounts": [mount]}]
if sys.argv[2] == "zenit-e54":
    nodes = [{"role": "control-plane"}, {"role": "worker", "extraMounts": [mount]}, {"role": "worker"}]
print(json.dumps({"kind": "Cluster", "apiVersion": "kind.x-k8s.io/v1alpha4", "nodes": nodes}))
PYCONFIG
    config=(--config "$dir/kind.json")
    images+=(zenit-e53/compare:v1 zenit-e53/warehouse:v1)
    if [[ $1 == matrix ]]; then images+=(zenit-e53/flink:v1); fi
    docker image inspect "${images[@]}" >/dev/null
  fi
  kind create cluster "${config[@]}" --name "$name" --kubeconfig "$KUBECONFIG" --wait 90s \
    --image kindest/node:v1.34.0@sha256:7416a61b42b1662ca6ca89f02028ac133a309a2a30ba309614e8ec94d976dc5a
  identity > "$dir/identity"
  guard
  local target=$node
  if [[ $name == zenit-e54 ]]; then
    target=$name-worker
    kubectl --context "$HELM_KUBECONTEXT" wait --for=condition=Ready nodes --all --timeout=90s
    k label nodes "$name-worker" "$name-worker2" zenit-e54-role=reader
    k taint nodes "$name-worker2" zenit-e54=detector:NoSchedule
    docker image save --platform linux/amd64 "$detector" |
      docker exec -i "$name-worker2" ctr -n k8s.io images import --platform linux/amd64 - >/dev/null
  fi
  docker image save --platform linux/amd64 "${images[@]}" "$detector" |
    docker exec -i "$target" ctr -n k8s.io images import --platform linux/amd64 - >/dev/null
}
operator() {
  guard
  package_check
  helm install keda "$package" --namespace keda --create-namespace --set image.pullPolicy=Never --wait --timeout 90s
  kubectl --context "$HELM_KUBECONTEXT" wait --for=condition=Available apiservice/v1beta1.external.metrics.k8s.io --timeout=45s
}
wait_for() {
  local limit=$((SECONDS + $1))
  shift
  until "$@"; do
    if (( SECONDS >= limit )); then echo "Tiempo agotado: $*" >&2; return 1; fi
    sleep 2
  done
}
metric() {
  local metric_name
  metric_name=$(k get scaledobject detector -o jsonpath='{.status.externalMetricNames[0]}') || return 1
  [[ "$metric_name" =~ ^[a-zA-Z0-9._-]+$ ]] || return 1
  k get --raw "/apis/external.metrics.k8s.io/v1beta1/namespaces/$ns/$metric_name?labelSelector=scaledobject.keda.sh%2Fname%3Ddetector" |
    python3 -c 'import json,sys
items=json.load(sys.stdin)["items"]
if len(items)!=1: sys.exit("Respuesta de KEDA ambigua")
v=items[0]["value"]
actual=float(v[:-1])/1000 if v.endswith("m") else float(v)
print("KEDA",items[0]["metricName"],"lag",actual)
if len(sys.argv)>1 and actual!=int(sys.argv[1]): sys.exit(1)' "$@"
}
gate_ready() {
  [[ $(k get pod servicio-0 -o 'jsonpath={.status.initContainerStatuses[?(@.name=="gate")].state.running.startedAt}') != "" ]]
}
run() {
  guard
  local mode=$1 id=$2 partitions=$3 replicas=$4 smoke=$5 enabled=false
  shift 5
  [[ $mode == fixed || $mode == keda ]] && [[ $id =~ ^[a-z][a-z0-9]{0,20}$ ]] || exit 2
  [[ $partitions =~ ^(3|6|12|24)$ && $replicas =~ ^[1-9][0-9]?$ ]] || exit 2
  ns=e53-$id
  if [[ $mode == keda ]]; then
    k get crd scaledobjects.keda.sh >/dev/null
    enabled=true
  fi
  local results="$dir"
  if [[ -n ${ZENIT_E53_SERIES:-} ]]; then
    [[ $ZENIT_E53_SERIES =~ ^series-[a-zA-Z0-9]+$ ]] || exit 2
    results="$dir/$ZENIT_E53_SERIES"
  fi
  local out="$results/$id"
  mkdir "$out"
  local opts=(--namespace "$ns" --set "partitions=$partitions,replicas=$replicas,keda.enabled=$enabled,smoke=$smoke")
  if [[ $# == 1 ]]; then opts+=(-f "$1"); elif [[ $# != 0 ]]; then exit 2; fi
  for part in bus detector; do
    helm template e53 "$chart" "${opts[@]}" -s "templates/$part.yaml" > "$out/$part.yaml"
  done
  (cd "$out" && sha256sum bus.yaml detector.yaml > manifests.sha256)
  cp "$dir/detector.id" "$out/"
  k create namespace "$ns"
  k create -f "$out/bus.yaml"
  kubectl --context "$HELM_KUBECONTEXT" -n "$ns" wait --for=condition=complete job/prepare --timeout=90s
  k logs job/prepare | tee "$out/prepare.log"
  k create -f "$out/detector.yaml"
  if [[ $enabled == true ]]; then
    kubectl --context "$HELM_KUBECONTEXT" -n "$ns" wait --for=condition=Ready scaledobject/detector --timeout=60s
    wait_for 20 k get hpa keda-hpa-detector -o yaml > "$out/hpa.yaml"
    if [[ $smoke == true ]]; then
      wait_for 40 gate_ready
      wait_for 35 metric 48 | tee "$out/initial.log"
      k exec servicio-0 -c gate -- touch /tmp/read
    fi
  fi
  kubectl --context "$HELM_KUBECONTEXT" -n "$ns" rollout status statefulset/servicio --timeout=60s
  if [[ $smoke == false ]]; then
    kubectl --context "$HELM_KUBECONTEXT" -n "$ns" exec servicio-0 -c servicio -- \
      env PYTHONPATH=/app python /tools/control.py ready "$partitions" "$replicas" | tee "$out/members.log"
  else
    kubectl --context "$HELM_KUBECONTEXT" -n "$ns" exec servicio-0 -c servicio -- \
      env PYTHONPATH=/app python /tools/control.py verify "$partitions" 48 "$replicas" | tee "$out/verification.log"
    if [[ $enabled == true ]]; then wait_for 25 metric 0 | tee "$out/final.log"; fi
  fi
}
case "${1:-}" in
  cycle)
    run keda ciclo 6 1 false infra/k8s/e53/policy.yaml
    guard
    timeout 150s python3 infra/k8s/e53/cycle.py "$dir/${ZENIT_E53_SERIES:-}/ciclo" --live ;;
  assets) assets ;;
  up) up ;;
  up-endurance) up matrix ;;
  up-compare) [[ $2 == pilot || $2 == matrix ]]; up "$2" ;;
  operator|operator-endurance) operator ;;
  smoke|start)
    action=$1; shift
    [[ $# == 4 || $# == 5 ]] || { echo "Uso: $action fixed|keda id particiones réplicas [valores.yaml]" >&2; exit 2; }
    smoke=false; if [[ $action == smoke ]]; then smoke=true; fi
    run "$1" "$2" "$3" "$4" "$smoke" "${@:5}" ;;
  lag) guard; [[ $2 =~ ^[a-z][a-z0-9]{0,20}$ ]]; ns=e53-$2; metric ;;
  down|down-endurance) guard; kind delete cluster --name "$name" --kubeconfig "$KUBECONFIG"; rm -f "$dir/identity" "$KUBECONFIG" ;;
  *) echo "Usa assets, up, operator, smoke, start, cycle, lag o down." >&2; exit 2 ;;
esac
