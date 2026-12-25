#!/usr/bin/env bash
# Desde la raíz del proyecto. Contrasta dos series nuevas con el paquete publicado.
set -euo pipefail
umask 077
export PYTHONHASHSEED=0
py=.venv/bin/python
"$py" -m eval.reserve.report --check >/dev/null
docker compose version
echo '5605c691d11a501382c383fecba37a7a552467da5ab7ba904ef5d6f3d62c5616  infra/flink/lib/flink-sql-connector-kafka-5.0.0-2.2.jar' | sha256sum -c -
"$py" -m eval.reserve.reference --download --check
prefix="run$(date -u +%Y%m%d%H%M%S)$$"
for run in "${prefix}a" "${prefix}b"; do
    "$py" -m eval.reserve.detect "$run" --workers "${WORKERS:-8}"
    "$py" -m eval.reserve.correlate "$run"
done
"$py" -m eval.reserve.report --compare "${prefix}a" "${prefix}b"
