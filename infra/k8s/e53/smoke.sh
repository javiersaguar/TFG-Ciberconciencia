#!/usr/bin/env bash
# Ejecutar las dos comprobaciones de E5.3a/b o el ciclo corto de E5.3c.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../../.."
lab=infra/k8s/e53/lab.sh
[[ $# == 0 || ( $# == 1 && $1 == cycle ) ]] || exit 2
mkdir -p data/e53
series=$(mktemp -d data/e53/series-XXXXXXXX)
export ZENIT_E53_SERIES=${series##*/}
echo "Evidencias en $series"
bash "$lab" up
trap 'bash "$lab" down' EXIT
if [[ ${1:-} == cycle ]]; then
  bash "$lab" operator
  bash "$lab" cycle
  diff -u eval/resultados/e53c.json "$series/ciclo/report.json"
  echo "El escalado y las secuencias coinciden con la referencia."
  exit 0
fi
bash "$lab" smoke fixed fija 3 2 infra/k8s/e53/small.yaml
bash "$lab" operator
bash "$lab" smoke keda cola 6 1
python3 infra/k8s/e53/report.py "$series" > "$series/report.json"
diff -u eval/resultados/e53.json "$series/report.json"
echo "Coinciden los recuentos, el reparto por lector, las métricas y los manifiestos."
