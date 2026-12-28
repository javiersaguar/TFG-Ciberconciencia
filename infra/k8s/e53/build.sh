#!/usr/bin/env bash
# Exportar la revisión de E1 sin copiar el directorio de trabajo de otro agente.
set -euo pipefail
cd "$(dirname "$0")/../../.."
rev=f48c890329c3922fdaf76353946c1f10b785d9fc
sigma=${ZENIT_SIGMA:-"$PWD/data/sigma-7e5653f"}
mkdir -p data/e53
ctx=$(mktemp -d "$PWD/data/e53/build.XXXXXXXX")
trap 'rm -rf -- "$ctx"' EXIT
git archive "$rev" detection pipeline | tar -xf - -C "$ctx"
cp infra/k8s/e53/{Dockerfile,requirements.txt} "$ctx/"
python3 - "$sigma" "$ctx" <<'PY'
from pathlib import Path
import hashlib,sys
src, target = map(Path, sys.argv[1:])
digest = hashlib.sha256()
dirs = ("rules/windows", "rules-threat-hunting/windows", "rules-emerging-threats")
for path in sorted((p for d in dirs for p in (src/d).rglob("*.yml")), key=lambda p: p.as_posix()):
    rel = path.relative_to(src)
    content = path.read_bytes()
    digest.update(rel.as_posix().encode() + b"\0" + content)
    dest = target/"data/sigma-7e5653f"/rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(content)
if digest.hexdigest() != "2a1c60c08e6e67c5ea7d1dcad2faf0f14d7cac7c0c9dc0178a7797fcbd498277":
    sys.exit("Falta la revisión de Sigma 7e5653f o no coincide su huella")
PY
docker build --label "org.opencontainers.image.revision=$rev" -t zenit-e53/detector:f48c890 "$ctx"
