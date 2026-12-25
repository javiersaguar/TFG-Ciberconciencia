#!/usr/bin/env bash
# Ejecutar desde la raíz en Linux o WSL2. Las tablas históricas son opcionales.
set -euo pipefail
umask 077
export PYTHONHASHSEED=0
py=.venv/bin/python
root=data/f7/v3
"$py" -m eval.v3.report --check >/dev/null
docker compose version
echo '5605c691d11a501382c383fecba37a7a552467da5ab7ba904ef5d6f3d62c5616  infra/flink/lib/flink-sql-connector-kafka-5.0.0-2.2.jar' | sha256sum -c -
"$py" -m eval.reserve.reference --download --check
"$py" -m eval.v3.reference --download --check
if [[ ! -f "$root/inputs/index.json" ]]; then
    "$py" -m eval.v3.inputs
fi
if [[ "${HISTORY:-0}" == 1 ]]; then
    "$py" -m eval.v3.separation --check
    "$py" -m eval.v3.history --check
fi
prefix="run$(date -u +%Y%m%d%H%M%S)$$"
"$py" -m eval.v3.control | tee "$root/$prefix.log"
control=$(tail -n 1 "$root/$prefix.log")
test -f "$control/control.json"
for id in "${prefix}a" "${prefix}b"; do
    for v in v2 v3; do
        "$py" -m eval.v3.detect "$id" "$v" --workers "${WORKERS:-8}"
        "$py" -m eval.v3.correlate "$id" "$v"
    done
done
"$py" -m eval.v3.report --compare "${prefix}a" "${prefix}b" --control "$control/control.json"
