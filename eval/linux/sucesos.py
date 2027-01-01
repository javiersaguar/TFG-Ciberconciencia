"""Guarda, por partida de ajuste, los sucesos que pueden usar las reglas. Así probar una regla tarda segundos y no minutos.

    python -m eval.linux.sucesos [PROCESOS]

Quedan los procesos, las conexiones, los ficheros creados o borrados, los etiquetados y los que tocan un fichero delicado.
"""
from collections import Counter
import gzip
import json
from multiprocessing import Pool
import re
import sys

from eval.linux.casino import etiquetas, leer, partidas
from eval.linux.medir import SALIDA

SUCESOS = SALIDA/"sucesos"
DELICADOS = re.compile(r"shadow|sudoers|\.ssh/|authorized_keys|ld\.so\.preload|docker\.sock|/etc/cron|_history|/etc/pam\.d|/var/log/"
                       r"|/Mail/|Maildir|/var/mail|/var/spool/mail|id_(rsa|ed25519|ecdsa)|\.(pem|key|kdbx|env)$|/proc/\d+/(mem|maps)")
NO_APORTAN = ("/dpkg", "/apt", "/apt-get", "/unpigz", "/filebeat")   # Instalan paquetes o leen los registros sin parar


def sirve(e, etiquetado):
    if etiquetado or e["class_uid"] in (1007, 4001, 3002):
        return True
    programa = ((e.get("actor") or {}).get("process") or {}).get("file", {}).get("path") or ""
    if programa.endswith(NO_APORTAN) or programa.startswith("/usr/bin/dpkg"):
        return False
    if e["class_uid"] == 1001 and e["activity_id"] in (1, 4, 5) or "first_seen" in e["unmapped"]:
        return True
    return any(r["type"] == "PATH" and DELICADOS.search(r.get("name") or "") for r in e["unmapped"]["auditd"])


def guardar(partida):
    marcas = etiquetas(partida)
    if not marcas:
        return partida, None
    marcados, cuenta = set().union(*(m["sucesos"] for m in marcas)), Counter()
    with gzip.open(SUCESOS/f"{partida}.jsonl.gz", "wt", encoding="utf-8", compresslevel=3) as f:
        for equipo, e in leer(partida):
            if e and sirve(e, (equipo, e["tfg"]["record_number"]) in marcados):
                e["tfg"]["equipo"] = equipo
                cuenta[e["class_uid"]] += 1
                f.write(json.dumps(e, ensure_ascii=False)+"\n")
    return partida, dict(cuenta)


if __name__ == "__main__":
    SUCESOS.mkdir(parents=True, exist_ok=True)
    with Pool(int(sys.argv[1]) if sys.argv[1:] else 20) as p:
        for n, (partida, cuenta) in enumerate(p.imap_unordered(guardar, partidas(), chunksize=1), 1):
            print(n, partida, cuenta, flush=True)
