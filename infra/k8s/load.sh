#!/usr/bin/env bash
# E5.2c usa su propio nodo y un espacio de nombres nuevo por corrida.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
dir="$PWD/data/e52c"
mkdir -p "$dir"
node=zenit-load-control-plane
chart=infra/k8s/zenit
export PATH="$PWD/data/e5/bin:$PATH" KUBECONFIG="$dir/kubeconfig"
export HELM_CONFIG_HOME="$dir/helm" HELM_CACHE_HOME="$dir/cache" HELM_DATA_HOME="$dir/helm-data"
unset HELM_KUBEAPISERVER HELM_KUBEASUSER HELM_KUBEASGROUPS HELM_KUBETOKEN HELM_KUBECAFILE
export HELM_KUBECONTEXT=kind-zenit-load
ns=e52-pilot
mode=run
k() {
  kubectl --context kind-zenit-load --namespace "$ns" "$@"
}
identity() {
  docker inspect --format '{{.Id}}' "$node" && k get namespace kube-system -o jsonpath='{.metadata.uid}'
}
check_cluster() {
  test -s "$dir/identity" && test -s "$KUBECONFIG" &&
    [[ $(identity) == "$(cat "$dir/identity")" ]] || {
    echo 'Identidad de zenit-load incorrecta.' >&2
    exit 1
  }
}
up() {
  local windows=/mnt/d/TFG-datos/external/comiset/e52/ready-a image
  test -f "$windows/manifest.json"
  if docker inspect "$node" >/dev/null 2>&1 || [[ -e "$dir/identity" ]]; then
    echo 'Ya existe zenit-load. Comprueba su estado.' >&2
    exit 1
  fi
  docker build -f infra/k8s/Loadfile -t zenit-e5/load:v1 .
  cat > "$dir/kind.yaml" <<EOF
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
  - role: control-plane
    extraMounts:
      - hostPath: $windows
        containerPath: /zenit-input
        readOnly: true
EOF
  kind create cluster --config "$dir/kind.yaml" --name zenit-load --kubeconfig "$KUBECONFIG" --wait 120s \
    --image kindest/node:v1.34.0@sha256:7416a61b42b1662ca6ca89f02028ac133a309a2a30ba309614e8ec94d976dc5a
  identity > "$dir/identity"
  check_cluster
  for image in zenit-e5/{redpanda,warehouse,flink,load}:v1; do
    docker image save --platform linux/amd64 "$image" |
      docker exec -i "$node" ctr -n k8s.io images import --platform linux/amd64 -
  done
}
case "${1:-}" in
  up) up ;;
  run|transport) check_cluster; mode=$1; source infra/k8s/load-run.sh
       install_load "${2:?}" "${3:?}" "${4:-pilot}"
       finish_load "$2" "$3" ;;
  matrix)
    check_cluster
    python3 -m infra.k8s.series "${2:?Falta el identificador de la matriz}"
    ;;
  park)
    check_cluster
    [[ ${2:-} =~ ^[a-z0-9][a-z0-9-]{0,30}$ ]]
    ns="e52-$2"
    run="$dir/$2"
    test -s "$run/report.json"
    [[ $(k get namespace "$ns" -o jsonpath='{.metadata.uid}') == "$(cat "$run/uid")" ]]
    k scale deployment --all --replicas=0
    k wait --for=delete pods -l app --timeout=150s
    date -u -Iseconds > "$run/parked"
    ;;
  suite)
    check_cluster
    source infra/k8s/load-run.sh
    tag=${2:?Falta el identificador de la serie}
    for scenario in pilot control mixed; do
      install_load "$scenario" "$tag-$scenario" "$tag-pilot"
      finish_load "$scenario" "$tag-$scenario"
    done
    python3 infra/k8s/summary.py "$dir/$tag-"{pilot,control,mixed} > "$dir/$tag.json"
    cmp eval/resultados/e52c.json "$dir/$tag.json"
    echo "E5.2c verificada para $tag."
    ;;
  status) check_cluster; k get pods -A ;;
  down) check_cluster; kind delete cluster --name zenit-load --kubeconfig "$KUBECONFIG"
        mv "$dir/identity" "$dir/identity.$(date +%s)" ;;
  *) echo 'Uso: bash infra/k8s/load.sh {up|run ESCENARIO ID [PILOTO]|suite ID|matrix ID|status|down}' >&2
     exit 2 ;;
esac
