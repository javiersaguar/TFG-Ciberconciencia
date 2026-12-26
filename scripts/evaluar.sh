#!/usr/bin/env bash
# Comprueba todas las cifras publicadas de la evaluación. Solo lectura: no cambia tablas ni resultados.
#   ./scripts/evaluar.sh            todo; necesita ClickHouse (docker compose --profile store up -d)
#   ./scripts/evaluar.sh --offline  solo lo que se recalcula desde los paquetes versionados
set -uo pipefail
cd "$(dirname "$0")/.."
export PYTHONHASHSEED=0
py=.venv/bin/python
offline=("eval.reserve.report" "eval.v3.report" "eval.perf.report" "eval.perf.figure" "eval.perf.http_tcp"
         "eval.windows_reserve.draw")
base=("eval.run_evaluation" "eval.substeps" "eval.technical" "eval.budgets" "eval.v3.history" "eval.v3.operation")
tasks=("${offline[@]}")
[[ "${1:-}" == "--offline" ]] || tasks+=("${base[@]}")
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
pids=()
for task in "${tasks[@]}"; do
    "$py" -m "$task" --check >"$logs/$task" 2>&1 &
    pids+=($!)
    # Cuatro a la vez, para no llenar la memoria.
    while (( $(jobs -rp | wc -l) >= 4 )); do wait -n || true; done
done
failed=0
for i in "${!tasks[@]}"; do
    if wait "${pids[$i]}"; then
        echo "correcto  ${tasks[$i]}"
    else
        failed=1
        echo "FALLO     ${tasks[$i]}"
        tail -n 3 "$logs/${tasks[$i]}" | sed 's/^/          /'
    fi
done
exit "$failed"
