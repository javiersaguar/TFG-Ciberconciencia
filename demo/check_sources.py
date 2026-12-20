"""Genera un inventario Markdown local. Sin red, servicios ni escrituras."""
import hashlib
import json
from pathlib import Path
from zipfile import BadZipFile, ZipFile

ROOT = Path(__file__).resolve().parents[1]
OTRF = ROOT / "data/Security-Datasets/datasets/compound"


def inspect_lines(stream):
    count = 0
    for line in stream:
        count += 1
        if not isinstance(json.loads(line), dict):
            raise ValueError(f"registro {count} sin objeto")
    if not count:
        raise ValueError("captura vacía")
    return count


def inspect_capture(path):
    if path.suffix != ".zip":
        with path.open("rb") as stream:
            return inspect_lines(stream), "JSONL"
    with path.open("rb") as stream:
        checksum = hashlib.file_digest(stream, "sha256").hexdigest()
    inventory = (ROOT / "docs/datasets-externos.md").read_text()
    relative = path.relative_to(ROOT / "data/Security-Datasets").as_posix()
    if not any(relative in row and checksum in row for row in inventory.splitlines()):
        raise ValueError("SHA-256 sin coincidencia en el inventario")
    with ZipFile(path) as archive:
        (member,) = [name for name in archive.namelist() if name.endswith(".json")]
        with archive.open(member) as stream:
            return inspect_lines(stream), "SHA-256, ZIP y JSONL"


def main():
    sources = {f"APT29 D{i}": OTRF / f"apt29/day{i}/apt29_evals_day{i}_manual.zip"
               for i in (1, 2)}
    sources.update({f"LSASS {i:02}": OTRF / f"LSASS_campaign_{i:02}" for i in range(1, 8)})
    sources["VM completa"] = ROOT / "data/emulation-lab/telemetry_clean_20260730_165025.json"
    print("| Captura | Registros | Comprobación |")
    print("|---|---:|---|")
    failed = False
    for label, path in sources.items():
        try:
            if path.is_dir():
                (path,) = path.glob("*.json")
            count, check = inspect_capture(path)
            print(f"| {label} | {count} | {check} |", flush=True)
        except (OSError, ValueError, BadZipFile) as error:
            failed = True
            print(f"| {label} | — | Revisar · {error} |")
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
