#!/usr/bin/env bash
# Solo APT29 día 1 y las reglas de Windows validadas. Sin acceso a reservas.
set -euo pipefail
cd "$(dirname "$0")/../.."
src=${ZENIT_INPUTS:-"$PWD"}
mkdir -p data/e5
test ! -e data/e5/sigma || test -f data/e5/sigma/.revision
rev=4faa9d9d378f726638eb1284e6efd53f1990ee82
if [[ ! -e data/e5/sigma ]]; then
  temp=$(mktemp -d data/e5/export.XXXXXX)
  git -C "$src/data/sigma" archive "$rev" rules/windows | tar -xf - -C "$temp"
  echo "$rev" > "$temp/.revision"
  mv "$temp" data/e5/sigma
fi
test "$(cat data/e5/sigma/.revision)" = "$rev"
digest=$(cd data/e5/sigma && find rules -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum)
[[ $digest == "b99dadeef4c7d622a136d4c66048eec2d588f57b13e8cb313d9b0ca182eaaa31  -" ]] ||
  { echo "Las reglas no coinciden con la revisión de D1." >&2; exit 1; }
cp "$src/data/Security-Datasets/datasets/compound/apt29/day1/apt29_evals_day1_manual.zip" data/e5/apt29.zip
cp "$src/infra/flink/lib/flink-sql-connector-kafka-5.0.0-2.2.jar" data/e5/kafka.jar
echo '98a073140860560d70080ace9142961be4f64b4862bae892d62d0f254d0fdbe5  data/e5/apt29.zip
5605c691d11a501382c383fecba37a7a552467da5ab7ba904ef5d6f3d62c5616  data/e5/kafka.jar' | sha256sum -c -
