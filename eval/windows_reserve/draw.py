"""Sorteo de la reserva de Windows (E0.2). Solo lee fichas YAML y punteros LFS, nunca una captura.

git clone --bare --depth 1 --filter=blob:limit=16k https://github.com/splunk/attack_data.git <clon>
python -m eval.windows_reserve.draw --population <clon>   # población válida
python -m eval.windows_reserve.draw                       # sorteo
python -m eval.windows_reserve.draw --check
"""
import argparse
from collections import defaultdict
import csv
import hashlib
import io
import os
from pathlib import Path, PurePosixPath
import re
import subprocess as sp

CODE = Path(__file__).parent
# El propio commit hace de semilla: así no se puede elegir una que convenga
REV = "5950536c6392deaf5332da997ce41c48f4ac4e05"
SIZE = {"attack_techniques": 95, "malware": 25}
LIMIT = 50_000_000
CHANNELS = {"XmlWinEventLog:Microsoft-Windows-Sysmon/Operational": "sysmon",
            "XmlWinEventLog:Microsoft-Windows-PowerShell/Operational": "powershell",
            "XmlWinEventLog:Security": "security"}
# Ya abierto en F7 y en FA, o apartado para desarrollo en E4
USED = {"T1003.001", "T1018", "T1033", "T1047", "T1053.005", "T1069.001", "T1070.001", "T1082", "T1482",
        "T1543.003", "T1053.003", "T1486", "T1490", "T1553.001", "lockbit_ransomware"}
FIELDS = ["stratum", "group", "capture", "path", "channel", "size", "sha256"]
POINTER = re.compile(rb"version https://git-lfs\S*\noid sha256:([0-9a-f]{64})\nsize (\d+)\n")


def table(rows):
    out = io.StringIO()
    writer = csv.DictWriter(out, FIELDS, lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return out.getvalue()


def read(name):
    with (CODE/name).open(newline="") as stream:
        return list(csv.DictReader(stream))


def blobs(repo):
    """Contenido de los ficheros pequeños. Sin red: lo que el filtro dejó fuera sale como ausente."""
    def git(*args, **kw):
        return sp.run(["git", "-C", repo, *args], check=True, capture_output=True,
                      env=dict(os.environ, GIT_NO_LAZY_FETCH="1"), **kw).stdout
    if git("rev-parse", "HEAD").decode().strip() != REV:
        raise ValueError("El clon no está en el commit fijado")
    tree = [r.split("\t") for r in git("ls-tree", "-r", "-z", "HEAD", "datasets").decode().split("\0") if r]
    data = git("cat-file", "--batch", input="".join(m.split()[2]+"\n" for m, _ in tree).encode())
    pos, found = 0, {}
    for _, path in tree:
        end = data.index(b"\n", pos)
        head, pos = data[pos:end].split(), end+1
        if head[-1] == b"missing":
            if path.endswith(".yml"):
                raise ValueError(f"Falta la ficha {path}")
            continue
        found[path] = data[pos:pos+int(head[2])]
        pos += int(head[2])+1
    return found


def population(repo):
    import yaml
    files = blobs(repo)
    captures = defaultdict(dict)
    for path, body in files.items():
        if not path.endswith(".yml"):
            continue
        card = yaml.safe_load(body)
        for item in card.get("datasets") or []:
            channel = CHANNELS.get(str(item.get("source")).strip())
            target = str(item.get("path", "")).lstrip("/")
            pointer = POINTER.fullmatch(files.get(target, b""))
            if channel and pointer:
                captures[str(PurePosixPath(target).parent)][target] = (channel, int(pointer[2]), pointer[1].decode())
    rows, seen = [], set()
    for capture, items in sorted(captures.items()):
        stratum, group = capture.split("/")[1:3]
        if stratum == "attack_techniques":
            group = group.upper()  # alguna carpeta viene en minúsculas
        channels = {c for c, _, _ in items.values()}
        hashes = {h for _, _, h in items.values()}
        if (stratum not in SIZE or group in USED or not channels & {"sysmon", "powershell"}
                or sum(n for _, n, _ in items.values()) > LIMIT or hashes & seen):
            continue
        seen |= hashes
        rows += [dict(zip(FIELDS, (stratum, group, capture, path, *items[path]))) for path in sorted(items)]
    return rows


def draw(rows):
    def turn(name):
        return hashlib.sha256(f"{REV}|{name}".encode()).hexdigest()
    groups = defaultdict(set)
    for row in rows:
        groups[row["stratum"], row["group"]].add(row["capture"])
    chosen = set()
    for stratum, size in SIZE.items():
        order = sorted((k for k in groups if k[0] == stratum), key=lambda k: turn("/".join(k)))
        if len(order) < size:
            raise ValueError(f"No hay {size} grupos en {stratum}")
        chosen |= {min(groups[k], key=turn) for k in order[:size]}
    return [r for r in rows if r["capture"] in chosen]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--population", metavar="CLON")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if args.population:
        (CODE/"population.csv").write_text(table(population(args.population)))
        return
    text = table(draw(read("population.csv")))
    if args.check:
        if (CODE/"draw.csv").read_text() != text:
            raise SystemExit("El sorteo guardado no coincide")
        return
    (CODE/"draw.csv").write_text(text)


if __name__ == "__main__":
    main()
