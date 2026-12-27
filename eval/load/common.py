"""Contratos de disco y de procedencia del ensayo COMISET."""
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

DISK = Path("/mnt/d")
BASE = DISK / "TFG-datos/external/comiset"
ROOT = BASE / "e52"
ZIP = BASE / "Comiset23_Real_Environment_Dataset.zip"
CENSUS = BASE / "real-completo/MANIFEST.json"
ZIP_SHA = "a4d501ce32857c1fb708725091f4d31c27ceafa520489dd3bbdd699321d629c6"
CENSUS_SHA = "838dc7e17272df0b41c93263a33c6b358c7b78e82fcb0d0eaefd7b02d8590593"
DATE = "2022-07-06"
HOURS = (6, 7)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def read(path):
    return json.loads(path.read_bytes())


def save(path, doc):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False, sort_keys=True, indent=2) + "\n")
    tmp.replace(path)


def revision(*files):
    return {"base": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
            "files": {name: sha(Path(__file__).with_name(name)) for name in ("common.py", *files)}}


def new_dir(name, gib):
    require(DISK.is_mount() and ROOT.resolve().is_relative_to(DISK), "Falta el disco externo")
    require(name.isascii() and name.replace("-", "").isalnum(), "Nombre de ensayo inválido")
    require(shutil.disk_usage(DISK).free >= gib * 2**30, f"Se requieren {gib} GiB libres")
    directory = ROOT / name
    directory.mkdir(parents=True, exist_ok=False)
    return directory


def cells():
    require(sha(CENSUS) == CENSUS_SHA, "Ha cambiado el manifiesto E0.4")
    census = read(CENSUS)
    require(census["completo"] and not census["fallos"], "Censo incompleto")
    selected = {(c["hora"], c["host"]): c for c in census["celdas"]
                if c["parte"] == "ajuste" and c["dia"] == DATE and c["hora"] in HOURS}
    require(all(sum(h == hour for h, _ in selected) == 13 for hour in HOURS), "Se esperaban 13 equipos")
    return selected
