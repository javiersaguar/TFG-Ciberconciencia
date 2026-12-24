"""Inventario de formato de APT3, sin extraer a disco, etiquetar ni invocar detectores."""
import gzip
import hashlib
import io
import json
import tarfile
from pathlib import Path

FOLDER = Path(__file__).resolve().parents[1] / "data/Security-Datasets/datasets/compound/windows/apt3"
ARCHIVES = {
    "caldera_attack_evals_round1_day1_2019-10-20201108.tar.gz":
        ("37d2f27f2c4fa35fa1cda926fa5b1a45497777107dd33ba04f03e0613a09636f", "winlog"),
    "empire_apt3.tar.gz": ("ab4d1ec4e44102c87946a974f93aa248e49e5001e01fac3f137ec7e61bbc18ed", "event_data"),
}


def inspect_archive(path, expected, field):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected or not raw.endswith(b"\n"):
        raise ValueError(f"{path.name}: fichero distinto al publicado en d9d40ef")
    # Solo para las dos huellas conocidas. LF externo al miembro gzip, sin tocar el original.
    with gzip.GzipFile(fileobj=io.BytesIO(raw[:-1])) as stream:
        with tarfile.open(fileobj=stream, mode="r|") as archive:
            member = archive.next()
            if not member or not member.isfile() or not member.name.endswith(".json"):
                raise ValueError(f"{path.name}: se esperaba un JSON")
            with archive.extractfile(member) as content:
                size = lines = valid = alternative = 0
                for line in content:
                    size += len(line)
                    lines += 1
                    try:
                        event = json.loads(line)
                    except (ValueError, UnicodeError) as error:
                        raise ValueError(f"{path.name}: JSON incorrecto en línea {lines}") from error
                    if not isinstance(event, dict) or "@timestamp" not in event:
                        raise ValueError(f"{path.name}: registro sin fecha en línea {lines}")
                    valid += field in event
                    alternative += field not in event and "user_data" in event
            if not lines or size != member.size or archive.next() is not None:
                raise ValueError(f"{path.name}: contenido TAR inesperado")
        # Obliga a validar CRC y longitud gzip, incluso tras el final lógico del TAR.
        while stream.read(1024 * 1024):
            pass
    return {"archive": path.name, "sha256": expected, "bytes_json": size, "lines": lines,
            "field": field, "with_timestamp_and_field": valid,
            "only_user_data": alternative, "other_schema": lines - valid - alternative}


if __name__ == "__main__":
    for name, (sha, key) in ARCHIVES.items():
        print(json.dumps(inspect_archive(FOLDER / name, sha, key)))
