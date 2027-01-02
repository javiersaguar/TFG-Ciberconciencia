"""Mide las reglas de Linux con CasinoLimit: partidas de un concurso con atacantes humanos y sucesos de auditd etiquetados.

    python -m eval.linux.casino             lee los registros completos
    python -m eval.linux.casino rapido      lee los sucesos que guardó eval.linux.sucesos: para probar una regla en segundos
    python -m eval.linux.casino evaluacion  las partidas de evaluación. Se mide una vez, con las reglas cerradas

Sin «evaluacion» solo abre las partidas de ajuste de eval/resultados/reparto-e4.csv. Lee el ZIP sin extraerlo. Deja el resumen en data/linux y,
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
from eval.embudo import familia, fila, tabla
from eval.linux.medir import CARPETAS, DE_TODO, EXTERNOS, PROPIAS, SALIDA
from pipeline.jobs.detect_job import build_alert
from pipeline.normalize import auditd

CASINO = EXTERNOS/"casinolimit"
EQUIPOS = {"start": "start-", "bastion": "bastion.", "meet": "meetingcam-", "intranet": "intranet-"}
REPARTO = Path("eval/resultados/reparto-e4.csv")


def partidas(parte="ajuste"):
    with REPARTO.open(encoding="utf-8") as f:
        return sorted(x["unidad"] for x in csv.DictReader(f) if x["conjunto"] == "casinolimit" and x["parte"] == parte)


def interna(partida):
    """True si la partida, aun siendo de ajuste, se aparta para comprobar: una de cada tres, según su huella."""
    return hashlib.sha256(f"interna/{partida}".encode()).digest()[0] < 85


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


def leer(partida):
    """(equipo, suceso) de los registros completos de una partida, sin extraerlos."""
    with zipfile.ZipFile(CASINO/"syslogs.zip") as z:
        for corto, principio in EQUIPOS.items():
            for n in sorted(n for n in z.namelist() if n.startswith(f"syslogs/{partida}/{principio}") and n.rsplit("/", 1)[-1].startswith("audit.log")):
                for e in auditd.normalizar(io.TextIOWrapper(z.open(n), encoding="utf-8", errors="replace", newline="\n"), corto, f"CASINO-{partida}"):
                    yield corto, e


def guardados(partida):
    with gzip.open(SALIDA/f"sucesos/{partida}.jsonl.gz", "rt", encoding="utf-8") as f:
        for linea in f:
            e = json.loads(linea)
            yield e["tfg"]["equipo"], e


def medir(partida, rapido=False, carpeta="casino"):
    marcas = etiquetas(partida)
    if not marcas:
        return partida, None
    motor, avisos, horas, ordenes, leidos, cuenta = MotorLinux(CARPETAS), [], {}, {}, set(), Counter()
    procesos, arranque = {}, {}   # (equipo, pid) -> su arranque; suceso etiquetado -> arranque de su proceso
    interesan = set().union(*(m["sucesos"] for m in marcas))
    SALIDA.joinpath(carpeta).mkdir(parents=True, exist_ok=True)
    with gzip.open(SALIDA/f"{carpeta}/{partida}.jsonl.gz", "wt", encoding="utf-8", compresslevel=3) as salida:
        for corto, e in (guardados if rapido else leer)(partida):
            if e is None:
                cuenta["ilegibles"] += 1
                continue
            k = corto, e["tfg"]["record_number"]
            cuenta["eventos"] += 1
            cuenta["procesos"] += e["class_uid"] == 1007
            orden = (e.get("process") or {}).get("cmd_line") or ((e.get("actor") or {}).get("process") or {}).get("cmd_line")
            quien = e.get("process") or (e.get("actor") or {}).get("process") or {}
            if (pid := quien.get("pid")) is not None and (e["class_uid"] == 1007 or "first_seen" in e["unmapped"]):
                procesos[corto, pid] = k, quien["file"]["path"], orden
            if k in interesan:
                # Una etiqueta puede señalar algo que el programa hace después de arrancar. La alerta está en el arranque.
                if (suyo := procesos.get((corto, pid))) and suyo[1] == quien["file"]["path"]:
                    arranque[k], orden = suyo[0], orden or suyo[2]
                    leidos.add(k)
                horas.setdefault(k, e["time"])
                ordenes.setdefault(k, orden or ((e.get("actor") or {}).get("process") or {}).get("name"))
                if e["class_uid"] or "first_seen" in e["unmapped"]:
                    leidos.add(k)
            for r, casados in motor.detectar(e):
                avisos.append((k, e["time"], r.id, orden or " ".join(map(str, casados.values()))))
                print(json.dumps(alerta(r, casados, e, partida), ensure_ascii=False), file=salida)
    return partida, resumir(marcas, avisos, horas, ordenes, leidos, arranque, motor.reglas, cuenta)


def resumir(marcas, avisos, horas, ordenes, leidos, arranque, reglas, cuenta):
    """Qué etiquetas tienen alerta, en sus sucesos o en el arranque de su proceso, y dónde cae cada alerta. La partida va de la primera acción etiquetada a la última."""
    por_suceso, de_suceso = defaultdict(set), defaultdict(set)
    for k, _, regla, _ in avisos:
        por_suceso[k].add(regla)
    for m in marcas:
        for k in m["sucesos"]:
            for uno in {k, arranque.get(k, k)}:
                de_suceso[uno].add(familia(m["tecnica"]))
    inicio, fin = (min(horas.values()), max(horas.values())) if horas else (0, 0)
    tecnicas = {i: set(map(familia, r.summary["techniques"])) for i, r in reglas.items()}
    filas = []
    for m in marcas:
        salen = set().union(*(por_suceso.get(k, ()) for x in m["sucesos"] for k in (x, arranque.get(x, x)))) - {DE_TODO}
        filas.append(dict(persona=m["persona"], dudosa=m["dudosa"],
                          ordenes=list(dict.fromkeys(o[:160] for k in sorted(m["sucesos"]) if (o := ordenes.get(k))))[:4],
                          **fila(m["tecnica"], any(k in horas for k in m["sucesos"]), any(k in leidos for k in m["sucesos"]),
                                 [reglas[i] for i in salen], PROPIAS.as_posix())))
    donde = defaultdict(Counter)
    for k, t, regla, _ in avisos:
        sitio = ("su técnica" if tecnicas[regla] & de_suceso[k] else "otra técnica") if k in de_suceso else \
                "sin etiquetar" if inicio <= t <= fin else "fuera de la partida"
        donde[regla][sitio] += 1
    return dict(etiquetas=filas, minutos=round((fin-inicio)/60_000), cuenta=dict(cuenta),
                reglas={i: dict(titulo=reglas[i].sigma.title, nivel=reglas[i].summary["rule_level"], senal=reglas[i].senal, **c) for i, c in donde.items()})


def resumen(salen):
    """Las acciones de personas, en las partidas con las que se ajusta y en las apartadas para comprobar."""
    cerradas = set(partidas("evaluación"))
    for titulo, es in (("AJUSTE", lambda p: p not in cerradas and not interna(p)), ("COMPROBACIÓN", lambda p: p not in cerradas and interna(p)),
                       ("EVALUACIÓN", cerradas.__contains__)):
        partes = {p: [f for f in r["etiquetas"] if f["persona"]] for p, r in salen.items() if r and es(p)}
        if not partes:
            continue
        print(titulo, len(partes), "partidas,", sum(salen[p]["minutos"] for p in partes)//60, "horas")
        print(tabla([f for filas in partes.values() for f in filas], por_tecnica=False))
        for cual in ("publicas", "todas"):
            print(f"  {cual}: partidas con alguna acción avisada con su técnica:", sum(any(f[cual] == "alerta" for f in x) for x in partes.values()))


def main(modo=""):
    if modo not in ("", "rapido", "evaluacion"):
        raise SystemExit(__doc__)
    evalua = modo == "evaluacion"
    nombre = "casino-evaluacion" if evalua else "casino"
    if evalua and (SALIDA/f"{nombre}.json").exists():
        raise SystemExit("La evaluación ya se midió. Repetirla después de tocar las reglas la convierte en ajuste.")
    with Pool(20) as p:
        salen = dict(p.starmap(medir, [(x, modo == "rapido", nombre) for x in partidas("evaluación" if evalua else "ajuste")], chunksize=1))
    (SALIDA/f"{nombre}.json").write_text(json.dumps(dict(sorted(salen.items())), ensure_ascii=False), encoding="utf-8")
    resumen(salen)


if __name__ == "__main__":
    main(*sys.argv[1:])
