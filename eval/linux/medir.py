"""Mide las reglas de Linux: qué pasos de un ataque de CAM-LDS dejan alerta y cuánto ruido hay en AIT.

    python -m eval.linux.medir ataque scenario_1_sudo_sshkey
    python -m eval.linux.medir ruido

Lee los ZIP del disco externo sin extraerlos. Método y límites en docs/v4-linux.md.
"""
from collections import Counter, defaultdict
from datetime import datetime, timezone
import io
import json
from multiprocessing import Pool
from pathlib import Path
import re
import sys
import zipfile

from detection.linux.motor import MotorLinux
from pipeline.normalize import auditd, syslog

EXTERNOS = Path("data/external")
SIGMA = Path("data/sigma-7e5653f")
PROPIAS = Path("detection/rules/linux")
CARPETAS = [SIGMA/"rules/linux", SIGMA/"rules-threat-hunting/linux", SIGMA/"rules-emerging-threats", PROPIAS]
SALIDA = Path("data/linux")
DESARROLLO = {"scenario_1_sudo_sshkey"}   # El escenario 3 y las capturas de AttackMate son la reserva: no se abren al ajustar
TEXTO = re.compile(r"(auth\.log|syslog|cron\.log)(\.\d+)?")
HORA = 3_600_000
DE_TODO = "c0d3734d-330f-4a03-aae2-65dacc6a8222"   # Webshell Remote Command Execution: avisa de todo lo que ejecuta www-data
VICTIMAS = "videoserver",
POSIBLES = {"shell", "msf-module", "msf-session", "ssh"}


def registros(z, equipo, patron):
    """Ficheros de auditd y de texto de un equipo dentro del ZIP: [(nombre, es de auditd)]."""
    for n in sorted(z.namelist()):
        if (m := patron.fullmatch(n)) and m[1] == equipo:
            base = n.rsplit("/", 1)[-1]
            if base.startswith("audit.log"):
                yield n, True
            elif TEXTO.fullmatch(base):
                yield n, False


def pasar(tarea):
    """Alertas y señales de un equipo, con el recuento de eventos por fichero."""
    fichero, equipo, patron, ano, dataset, desde, hasta = tarea
    motor, salen, cuenta, tiempos, rastro = MotorLinux(CARPETAS), [], Counter(), [], []
    with zipfile.ZipFile(fichero) as z:
        for nombre, de_auditd in registros(z, equipo, re.compile(patron)):
            lineas = io.TextIOWrapper(z.open(nombre), encoding="utf-8", errors="replace", newline="\n")
            eventos = auditd.normalizar(lineas, equipo, dataset) if de_auditd else syslog.normalizar(lineas, ano, equipo, dataset)
            for e in eventos:
                if e is None:
                    cuenta["ilegibles"] += 1
                    continue
                if not desde <= e["time"] < hasta:
                    cuenta["fuera de fecha"] += 1
                    continue
                cuenta["auditd" if de_auditd else "texto", e["type_name"]] += 1
                tiempos.append(e["time"])
                if e["class_uid"] == 1007:
                    rastro.append((e["time"], e["process"].get("cmd_line")))
                for r, casados in motor.detectar(e):
                    orden = (e.get("process") or {}).get("cmd_line") or " ".join(str(v) for v in casados.values())
                    salen.append(dict(equipo=equipo, time=e["time"], regla=r.id, titulo=r.sigma.title, nivel=r.summary["rule_level"],
                                      senal=r.senal, tecnicas=r.summary["techniques"], orden=orden[:300], fichero=nombre))
    return equipo, {" · ".join(k) if isinstance(k, tuple) else k: v for k, v in sorted(cuenta.items(), key=str)}, salen, (min(tiempos), max(tiempos)) if tiempos else None, rastro


def en_paralelo(tareas):
    with Pool(min(6, len(tareas))) as p:
        return p.map(pasar, tareas, chunksize=1)


def pasos_de(z, nombre):
    """Órdenes de AttackMate con su hora de inicio y las técnicas que declara el autor."""
    fichero = next(n for n in z.namelist() if re.search(r"attackmate[^/]*\.json$", n))
    pasos = []
    for linea in z.read(fichero).decode().splitlines():
        if linea.strip():
            p = json.loads(linea)
            tecnicas = ((p["parameters"].get("metadata") or {}).get("techniques") or "").replace(" ", "")
            ms = int(datetime.fromisoformat(p["start-datetime"]).replace(tzinfo=timezone.utc).timestamp()*1000)
            pasos.append(dict(time=ms, tipo=p["type"], orden=p["cmd"], tecnicas=[t for t in tecnicas.split(",") if t]))
    return pasos


def familia(tecnica):
    return tecnica.upper().split(".")[0]


def cubrir(pasos, avisos, rastro):
    """A cada paso, los avisos que salen desde que empieza hasta que empieza el siguiente. No cuenta lo que ese equipo ya
    hacía antes del ataque: el mismo aviso con la misma orden. Las esperas del guion cuentan como parte del paso anterior.
    `procesos nuevos` dice si el paso dejó alguna orden registrada: sin ella, ninguna regla de procesos puede verlo."""
    de_antes = {(a["equipo"], a["regla"], a["orden"]) for a in avisos if a["time"] < pasos[0]["time"]}
    nuevos = [a for a in avisos if a["equipo"] in VICTIMAS and (a["equipo"], a["regla"], a["orden"]) not in de_antes]
    ya = {o for t, o in rastro if t < pasos[0]["time"]}
    pasos, filas = [p for p in pasos if p["tipo"] in POSIBLES], []
    for paso, siguiente in zip(pasos, [*pasos[1:], dict(time=pasos[-1]["time"]+60_000)]):
        if not paso["tecnicas"]:
            continue
        suyos = [a for a in nuevos if paso["time"]-1000 <= a["time"] < siguiente["time"]-1000]
        quiere = {familia(t) for t in paso["tecnicas"]}
        fila = dict(orden=paso["orden"][:120], tecnicas=paso["tecnicas"])
        fila["procesos nuevos"] = len({o for t, o in rastro if paso["time"]-1000 <= t < siguiente["time"]-1000 and o not in ya})
        for clase, son in (("alertas", [a for a in suyos if not a["senal"]]), ("señales", [a for a in suyos if a["senal"]])):
            fila[clase] = sorted({a["titulo"] for a in son if a["regla"] != DE_TODO})
            fila[clase+" con su técnica"] = sorted({a["titulo"] for a in son if a["regla"] != DE_TODO and quiere & set(map(familia, a["tecnicas"]))})
        fila["regla que avisa de todo"] = any(a["regla"] == DE_TODO for a in suyos)
        filas.append(fila)
    return filas


def por_regla(avisos):
    """Veces que salta cada regla, y cuántas quedan si se cuenta una por equipo y hora."""
    veces, horas = Counter(), defaultdict(set)
    for a in avisos:
        k = a["nivel"], a["titulo"]
        veces[k] += 1
        horas[k].add((a["equipo"], a["time"]//HORA))
    return [dict(nivel=n, regla=t, veces=v, equipo_hora=len(horas[n, t])) for (n, t), v in sorted(veces.items(), key=lambda x: -x[1])]


def ataque(nombre, abrir_reserva=False):
    if nombre not in DESARROLLO and not abrir_reserva:
        raise SystemExit(f"{nombre} es de la reserva. Solo se abre con --reserva, y una vez.")
    fichero = EXTERNOS/"cam-lds-v2"/f"{nombre}.zip"
    with zipfile.ZipFile(fichero) as z:
        pasos = pasos_de(z, nombre)
        equipos = sorted({m[1] for n in z.namelist() if (m := re.fullmatch(r".*?([^/]+)/logs/.*audit\.log", n))})
    dia = pasos[0]["time"]//(24*HORA)*24*HORA
    ano = datetime.fromtimestamp(dia/1000, timezone.utc).year
    partes = en_paralelo([(fichero, e, r".*?([^/]+)/logs/.*", ano, nombre, dia, dia+24*HORA) for e in equipos])
    avisos = [a for _, _, salen, _, _ in partes for a in salen]
    filas, fin = cubrir(pasos, avisos, [r for e, *_, rastro in partes if e in VICTIMAS for r in rastro]), pasos[-1]["time"]+60_000
    fuera = [a for a in avisos if not a["senal"] and (a["equipo"] not in VICTIMAS or not pasos[0]["time"]-1000 <= a["time"] < fin)]
    horas = {e: round((t[1]-t[0])/HORA, 2) for e, _, _, t, _ in partes if t}
    return dict(captura=nombre, eventos={e: c for e, c, *_ in partes}, horas=horas, pasos=filas,
                resumen=dict(pasos=len(filas), **{k: sum(bool(f[k]) for f in filas) for k in filas[0] if k not in ("orden", "tecnicas")}),
                durante=por_regla([a for a in avisos if a["equipo"] in VICTIMAS and pasos[0]["time"]-1000 <= a["time"] < fin]),
                alertas_fuera_del_ataque=por_regla(fuera))


def ruido():
    """AIT russellmitchell, sin el tramo del ataque. auditd no registra ahí los procesos: solo sesiones y servicios."""
    fichero = EXTERNOS/"ait-log-data-set-v2/russellmitchell.zip"
    desde, hasta = (int(datetime(2022, 1, d, tzinfo=timezone.utc).timestamp()*1000) for d in (21, 25))
    with zipfile.ZipFile(fichero) as z:
        equipos = sorted({m[1] for n in z.namelist() if (m := re.fullmatch(r"gather/([^/]+)/logs/(?:auth\.log|syslog)[.\d]*", n))})
        marcas = []
        for n in z.namelist():
            if re.fullmatch(r"labels/[^/]+/logs/(?:audit/audit\.log|auth\.log[.\d]*|syslog[.\d]*)", n):
                lineas = z.read("gather"+n[6:]).decode("utf-8", "replace").splitlines()
                for etiqueta in map(json.loads, z.read(n).decode().splitlines()):
                    linea = lineas[etiqueta["line"]-1]
                    hora = auditd.leer_linea(linea)
                    e = None if hora else syslog.leer_linea(linea, 2022)
                    if hora or e:
                        marcas.append(auditd.epoca(hora[0])[0] if hora else e["time"])
    tramo = min(marcas)-HORA, max(marcas)+HORA
    partes = en_paralelo([(fichero, e, r"gather/([^/]+)/logs/(?:audit/)?[^/]+", 2022, "russellmitchell", desde, hasta) for e in equipos])
    limpios = [a for _, _, salen, _, _ in partes for a in salen if not tramo[0] <= a["time"] < tramo[1]]
    horas = len(equipos)*((hasta-desde)-(min(tramo[1], hasta)-max(tramo[0], desde)))/HORA
    alertas = [a for a in limpios if not a["senal"]]
    return dict(captura="russellmitchell", equipos=equipos, horas_equipo=round(horas, 1),
                tramo_del_ataque=[datetime.fromtimestamp(t/1000, timezone.utc).isoformat() for t in tramo],
                eventos={e: c for e, c, *_ in partes}, alertas=len(alertas), alertas_por_equipo_y_hora=round(len(alertas)/horas, 4),
                por_regla=por_regla(limpios))


def main(args):
    sale = ruido() if args[0] == "ruido" else ataque(args[1], "--reserva" in args)
    SALIDA.mkdir(parents=True, exist_ok=True)
    destino = SALIDA/f"{sale['captura']}.json"
    destino.write_text(json.dumps(sale, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: v for k, v in sale.items() if k != "eventos"}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(sys.argv[1:])
