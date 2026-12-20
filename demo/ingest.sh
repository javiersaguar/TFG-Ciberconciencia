#!/usr/bin/env bash
# Uso interno desde run_d1.sh, siempre en un proyecto nuevo.
set -euo pipefail
: "${D1_DIR:?}" "${D1_PROJECT:?}"
dc=(docker compose -p "$D1_PROJECT" -f demo/compose.d1.yaml)
"${dc[@]}" up -d --wait --wait-timeout 100
for pair in raw.host.windows:3 norm.events:6 det.alerts:3 dlq.normalize:1 dlq.detect:1 det.campaigns:3 det.p1_flujo:3 det.p2_flujo:3 det.p3_flujo:3; do
  "${dc[@]}" exec -T redpanda rpk topic create "${pair%:*}" -p "${pair#*:}" -c retention.ms=-1
done
py=.venv/bin/python
zip=data/Security-Datasets/datasets/compound/apt29/day1/apt29_evals_day1_manual.zip
echo "98a073140860560d70080ace9142961be4f64b4862bae892d62d0f254d0fdbe5  $zip" | sha256sum --check
unzip -p "$zip" "*.json" > "$D1_DIR/day1.jsonl"
broker=127.0.0.1:${D1_BROKER_PORT:-19092}
"$py" -m pipeline.replay_dataset --brokers "$broker" --file "$D1_DIR/day1.jsonl" --dataset-id SDWIN-200501225525 --speed 0 > "$D1_DIR/replay.log" 2>&1
tail -6 "$D1_DIR/replay.log"
if grep -qE 'ERROR|WARN' "$D1_DIR/replay.log"; then exit 1; fi
opts=(--brokers "$broker" --from-beginning --idle-exit 10)
"$py" -u -m pipeline.jobs.normalize_job "${opts[@]}" > "$D1_DIR/normalize.log" 2>&1
tail -4 "$D1_DIR/normalize.log"
unset TFG_SIGMA_PALABRAS_CLAVE
pids=()
for i in {1..6}; do
  "$py" -u -m demo.detect_partition "$((i-1))" --group-id "d1-part-$i" "${opts[@]}" > "$D1_DIR/detect-$i.log" 2>&1 &
  pids+=("$!")
done
failed=0
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
exit "$failed"
