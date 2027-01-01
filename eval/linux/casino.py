"""Mide las reglas de Linux con CasinoLimit: partidas de un concurso con atacantes humanos y sucesos de auditd etiquetados.

    python -m eval.linux.casino [PROCESOS]

Solo abre las partidas de ajuste de eval/resultados/reparto-e4.csv. Lee el ZIP sin extraerlo. Deja el resumen en data/linux y,
por partida, las alertas que leen P1 y P3. Método y límites en docs/v4-linux.md.
"""
from collections import Counter, defaultdict
import csv
import gzip
import hashlib
import io
import json
from multiprocessing import Pool
from pathlib import Path
import sys
import zipfile

from detection.linux.motor import MotorLinux
from eval.linux.medir import CARPETAS, DE_TODO, EXTERNOS, PROPIAS, SALIDA, familia
from pipeline.jobs.detect_job import build_alert
from pipeline.normalize import auditd

CASINO = EXTERNOS/"casinolimit"
EQUIPOS = {"start": "start-", "bastion": "bastion.", "meet": "meetingcam-", "intranet": "intranet-"}
REPARTO = Path("eval/resultados/reparto-e4.csv")


def partidas(parte="ajuste"):
    with REPARTO.open(encoding="utf-8") as f:
        return sorted(x["unidad"] for x in csv.DictReader(f) if x["conjunto"] == "casinolimit" and x["parte"] == parte)


def etiquetas(partida):
    """Las etiquetas de una partida, con quién las puso. Un programa etiquetó más de la mitad."""
    with zipfile.ZipFile(CASINO/"output.zip") as z:
        try:
            crudas = json.loads(z.read(f"output/system_labels/{partida}.json"))
        except KeyError:
            return []
    return [dict(tecnica=e["technique"], persona=any(not q[0].startswith("auto") for q in e["labelled_by"]), dudosa=bool(e["doubt"]),
                 sucesos={(equipo, int(serie)) for serie, _, equipo in (u.partition("-") for u in e["event_uids"])}) for e in crudas.values()]


def alerta(regla, casados, e, partida):
    """La alerta como la esperan los patrones: event_id es un número, y el de SYSCALL en auditd es 1300."""
    huella = hashlib.sha256(f"{partida}|{e['device']['hostname']}|{e['tfg']['record_number']}|{e['time']}".encode()).hexdigest()
    a = build_alert(regla, casados, e, f"CASINO-{partida}", huella)
    a["source_event"]["event_id"] = 1300 if a["source_event"]["event_id"] == "SYSCALL" else None
    a["tfg"]["detector"] = "sigma-v4-linux"
    return a


def medir(partida):
    marcas = etiquetas(partida)
    if not marcas:
        return partida, None
    motor, avisos, horas, ordenes, cuenta = MotorLinux(CARPETAS), [], {}, {}, Counter()
    interesan = set().union(*(m["sucesos"] for m in marcas))
    SALIDA.joinpath("casino").mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(CASINO/"syslogs.zip") as z, gzip.open(SALIDA/f"casino/{partida}.jsonl.gz", "wt", encoding="utf-8", compresslevel=3) as salida:
        for corto, principio in EQUIPOS.items():
            for n in sorted(n for n in z.namelist() if n.startswith(f"syslogs/{partida}/{principio}") and n.rsplit("/", 1)[-1].startswith("audit.log")):
                for e in auditd.normalizar(io.TextIOWrapper(z.open(n), encoding="utf-8", errors="replace", newline="\n"), corto, f"CASINO-{partida}"):
                    if e is None:
                        cuenta["ilegibles"] += 1
                        continue
                    k = corto, e["tfg"]["record_number"]
                    cuenta["eventos"] += 1
                    cuenta["procesos"] += e["class_uid"] == 1007
                    orden = (e.get("process") or {}).get("cmd_line")
                    if k in interesan:
                        horas.setdefault(k, e["time"])
                        ordenes.setdefault(k, orden)
                    for r, casados in motor.detectar(e):
                        avisos.append((k, e["time"], r.id, orden or " ".join(map(str, casados.values()))))
                        print(json.dumps(alerta(r, casados, e, partida), ensure_ascii=False), file=salida)
    return partida, resumir(marcas, avisos, horas, ordenes, {i: r for i, r in motor.reglas.items()}, cuenta)


def resumir(marcas, avisos, horas, ordenes, reglas, cuenta):
    """Qué etiquetas tienen alerta y dónde cae cada alerta. La partida va de la primera acción etiquetada a la última."""
    por_suceso, de_suceso = defaultdict(set), defaultdict(set)
    for k, _, regla, _ in avisos:
        por_suceso[k].add(regla)
    for m in marcas:
        for k in m["sucesos"]:
            de_suceso[k].add(familia(m["tecnica"].split(":")[0]))
    inicio, fin = (min(horas.values()), max(horas.values())) if horas else (0, 0)
    tecnicas = {i: set(map(familia, r.summary["techniques"])) for i, r in reglas.items()}
    filas = []
    for m in marcas:
        quiere = familia(m["tecnica"].split(":")[0])
        salen = set().union(*(por_suceso[k] for k in m["sucesos"] if k in por_suceso)) - {DE_TODO}
        propias = {i for i in salen if PROPIAS.as_posix() in reglas[i].fichero}
        publicas = salen-propias
        fila = dict(tecnica=m["tecnica"], persona=m["persona"], dudosa=m["dudosa"], en_el_registro=any(k in horas for k in m["sucesos"]),
                    ordenes=list(dict.fromkeys(o[:160] for k in sorted(m["sucesos"]) if (o := ordenes.get(k))))[:4],
                    propia=any(not reglas[i].senal for i in propias))
        for clase, son in (("alerta", {i for i in publicas if not reglas[i].senal}), ("señal", {i for i in publicas if reglas[i].senal})):
            fila[clase], fila[clase+" de su técnica"] = bool(son), any(quiere in tecnicas[i] for i in son)
        filas.append(fila)
    donde = defaultdict(Counter)
    for k, t, regla, _ in avisos:
        sitio = ("su técnica" if tecnicas[regla] & de_suceso[k] else "otra técnica") if k in de_suceso else \
                "sin etiquetar" if inicio <= t <= fin else "fuera de la partida"
        donde[regla][sitio] += 1
    return dict(etiquetas=filas, minutos=round((fin-inicio)/60_000), cuenta=dict(cuenta),
                reglas={i: dict(titulo=reglas[i].sigma.title, nivel=reglas[i].summary["rule_level"], senal=reglas[i].senal, **c) for i, c in donde.items()})


def main(procesos=20):
    todas = partidas()
    with Pool(procesos) as p:
        salen = {}
        for n, (partida, r) in enumerate(p.imap_unordered(medir, todas, chunksize=1), 1):
            salen[partida] = r
            print(n, partida, r and (len(r["etiquetas"]), r["cuenta"]), flush=True)
    (SALIDA/"casino.json").write_text(json.dumps(dict(sorted(salen.items())), ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main(*map(int, sys.argv[1:]))
