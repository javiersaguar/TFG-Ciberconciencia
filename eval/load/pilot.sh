#!/usr/bin/env bash
# Ejecutar únicamente un intervalo corto en un broker efímero e independiente de E5.1.
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ $# -lt 2 || $# -gt 4 ]]; then
  echo "Uso: bash eval/load/pilot.sh PREPARACION INFORME.json [mixed|control|background] [INICIO]" >&2
  exit 2
fi
image=redpandadata/redpanda@sha256:218469e5d088757bb2c3ff4c5e272f7eebdc4e94c933e6e15aff10b845cbcd07
cid=$(docker run --rm -d --name "zenit-e52-pilot-$$" --memory=3g --cpus=2 \
  -p 127.0.0.1:39152:39152 "$image" redpanda start --smp=1 --memory=2G --reserve-memory=0M \
  --overprovisioned --node-id=0 --check=false --kafka-addr=0.0.0.0:39152 \
  --advertise-kafka-addr=127.0.0.1:39152)
trap 'docker stop --time 10 "$cid" >/dev/null' EXIT
for i in {1..60}; do
  if docker exec "$cid" rpk cluster health -X brokers=127.0.0.1:39152 2>/dev/null | grep -q 'Healthy:.*true'; then
    python -m eval.load.run "$1" "$2" --mode "${3:-mixed}" --start "${4:-600}" --seconds 10 --broker 127.0.0.1:39152
    exit 0
  fi
  sleep 1
done
echo "El broker del piloto no está listo" >&2
exit 1
