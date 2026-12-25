"""Qué se sabía del ataque en cada momento: el grafo de derivación con hora (portal, 24-12-2026).

`rutas` razona con todo el escenario a la vez. Para situarse en un instante, o para probar qué pasaría si se aísla un
equipo, hace falta saber DESDE CUÁNDO se cumple cada paso. Este módulo da hora a cada hecho del razonador, lo ejecuta
con las reglas de siempre en cada instante en que cambia algo y anota cuándo aparece cada paso, en qué se apoya y
cuándo lo confirma un incidente. No añade reglas ni supone nada nuevo.

La hora de cada hecho es la de la telemetría que lo demuestra:
  conn, service         primera conexión observada
  logon                 primer inicio de sesión de ese tipo
  admin_of, user        primera vez que se ve el privilegio o la cuenta
  session_prior         primera actividad de la cuenta en el equipo
  campaign              última evidencia del incidente: antes no se puede dar por completo
  contact               primera conexión con el equipo del adversario
  attacker_at           cuando se conoce el primer incidente: antes nadie sabe que esa dirección es del adversario
  host, asset, vuln_*   siempre: son el inventario declarado de la organización

La hora de un incidente no incluye lo que tarda el sistema en procesarlo; esa latencia se mide aparte (F7).

El resultado es UN documento por escenario, que se guarda como nodo :Situation y sirve la API. Antes de darlo por
bueno se comprueba que, en cada instante, partiendo de `adversario` se llega exactamente a lo que deriva
attack_v2.dl, y que con todos los hechos coincide con la capa `derivada`.

Uso (desde la raíz del repo, con Neo4j levantado y después de graph.pipeline … rutas):
  .venv/bin/python -m graph.situacion apt29-day2
"""
import argparse
import json
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

from graph.datalog import razonar
from graph.datalog.exportar import CONSULTAS, celda

HILOS = 8
SIEMPRE = 0
POSIBLES = Path(razonar.__file__).parent / "situacion.dl"
TITULOS = {"apt29-day1": "APT29, día 1", "apt29-day2": "APT29, día 2"}
H = "(h:Host {escenario: $e})"
# Los mismos hechos que graph.datalog.exportar y una última columna: desde cuándo se conocen (milisegundos UTC).
CON_HORA = {
    "host": f"MATCH {H}-[:IN_ZONE]->(z:Zone) RETURN h.name, h.role, z.kind, CASE WHEN z.cidr = '' THEN z.kind ELSE z.cidr END, 0",
    "conn": f"MATCH {H}-[c:CONNECTS_TO]->(b:Host) RETURN h.name, b.name, c.proto, c.port, min(c.first_seen)",
    "service": f"MATCH {H}-[:RUNS]->(s:Service) OPTIONAL MATCH (:Host)-[c:CONNECTS_TO {{proto: s.proto, port: s.port}}]->(h) "
               "RETURN h.name, s.proto, s.port, min(c.first_seen)",
    "logon": f"MATCH (u:User)-[l:LOGGED_ON]->{H} UNWIND range(0, size(l.logon_types) - 1) AS i "
             "RETURN u.name, h.name, l.logon_types[i], l.logon_first_seen[i]",
    "admin_of": f"MATCH (u:User)-[a:ADMIN_OF]->{H} RETURN u.name, h.name, a.first_seen",
    "session_prior": f"MATCH (u:User)-[s:HAS_SESSION]->{H} RETURN u.name, h.name, s.first_activity",
    "user": "MATCH (u:User {escenario: $e})-[r:LOGGED_ON|ADMIN_OF|HAS_SESSION]->() "
            "RETURN u.name, min(coalesce(r.first_seen, r.first_activity))",
    "builtin_admin": "MATCH (u:User {escenario: $e})-[r:LOGGED_ON|ADMIN_OF|HAS_SESSION]->() WHERE u.builtin_admin "
                     "RETURN u.name, min(coalesce(r.first_seen, r.first_activity))",
    "campaign": f"MATCH (c:Campaign)-[o:OBSERVED_ON]->{H} RETURN c.id, c.pattern_id, h.name, o.role, c.last_seen",
    "campaign_tech": "MATCH (c:Campaign {escenario: $e}) UNWIND c.techniques AS t RETURN c.id, t, c.last_seen",
    "attacker_at": f"MATCH (:Adversary)-[:LOCATED_AT]->{H} CALL () {{ MATCH (c:Campaign {{escenario: $e}}) "
                   "RETURN min(c.last_seen) AS t } RETURN h.name, t",
    "contact": f"MATCH {H}-[c:CONNECTS_TO]->(x:Host)<-[:LOCATED_AT]-(:Adversary) WITH h, x, min(c.first_seen) AS t "
               "CALL () { MATCH (:TfgObject {escenario: $e})-[r:CONNECTS_TO]->() RETURN min(r.first_seen) AS t0 } "
               "RETURN h.name, x.name, toInteger((t - t0) / 1000), t",
}
DECLARADOS = ("vuln_remote", "vuln_local", "asset")          # la misma consulta: valen siempre
CONTEXTO = {
    "devices": f"MATCH {H}-[:IN_ZONE]->(z:Zone) RETURN h.name AS name, h.role AS role, z.kind AS zone_kind, "
               "CASE WHEN z.cidr = '' THEN z.kind ELSE z.cidr END AS zone, h.ips AS ips, h.monitored AS monitored, "
               "EXISTS { (:Adversary)-[:LOCATED_AT]->(h) } AS attacker ORDER BY name",
    "connections": f"MATCH {H}-[c:CONNECTS_TO]->(b:Host) RETURN h.name AS source, b.name AS target, c.proto AS proto, "
                   "c.port AS port, c.service AS service, c.events AS events, c.first_seen AS first_seen, "
                   "c.last_seen AS last_seen ORDER BY source, target, port, proto",
    "assets": f"MATCH {H}-[:HOSTS]->(a:Asset) RETURN a.name AS name, h.name AS device, a.criticality AS criticality, "
              "a.required_privilege AS required_privilege, a.reason AS reason ORDER BY criticality DESC, name",
    "vulnerabilities": f"MATCH {H}-[r:HAS_VULN]->(v:Vulnerability) RETURN v.cve AS cve, v.name AS name, h.name AS device, "
                       "v.access AS access, v.cvss AS cvss, v.epss AS epss, v.kev AS kev, r.port AS port, "
                       "r.reason AS reason ORDER BY cve, device",
    "incidents": "MATCH (c:Campaign {escenario: $e})-[o:OBSERVED_ON]->(h:Host) WITH c, h, o ORDER BY o.role DESC, h.name "
                 "RETURN c.id AS incident_id, c.pattern_id AS pattern_id, c.first_seen AS first_seen, c.last_seen AS last_seen, "
                 "collect({name: h.name, role: o.role}) AS devices ORDER BY last_seen, incident_id",
    "accounts": "MATCH (u:User {escenario: $e}) RETURN u.name AS name, u.domain AS domain, u.builtin_admin AS builtin_admin, "
                "COLLECT { MATCH (u)-[a:ADMIN_OF]->(h:Host) RETURN {device: h.name, since: a.first_seen} ORDER BY h.name } AS admin_of, "
                "COLLECT { MATCH (u)-[s:HAS_SESSION]->(h:Host) RETURN {device: h.name, since: s.first_activity} ORDER BY h.name } "
                "AS sessions ORDER BY name",
}
# Qué es cada parte del identificador de un paso. La regla 0 no está: la aplica quien razona (administrador → usuario).
PARTES = {"R1": ("at", "account"), "R2": ("at", "cve"), "R3": ("at", "account"), "R4": ("at", "account"),
          "R5": ("source", "account", "target", "port"), "R6": ("source", "account", "target"), "R7": ("source", "target", "cve"),
          "R8": ("source", "target", "cve"), "R9": ("account",), "R10": ("at",), "R11": ("at",), "R12": ("at", "account")}


# ------------------------------------------------------------------ hechos con hora
def leer_hechos(sesion, escenario):
    """{relación: {tupla: ms}} y, con los mismos hechos sin hora, la comprobación de que no falta ni sobra ninguno."""
    hechos = {}
    for rel, (_, consulta) in CONSULTAS.items():
        sin_hora = {tuple(celda(v) for v in f) for f in sesion.run(consulta, e=escenario).values()}
        if rel in DECLARADOS:
            hechos[rel] = dict.fromkeys(sin_hora, SIEMPRE)
            continue
        con_hora = {}
        for *fila, desde in sesion.run(CON_HORA[rel], e=escenario).values():
            if desde is None:
                raise ValueError(f"{escenario}: {rel}{tuple(fila)} no tiene hora")
            t = tuple(celda(v) for v in fila)
            con_hora[t] = min(desde, con_hora.get(t, desde))
        if set(con_hora) != sin_hora:
            raise ValueError(f"{escenario}: los hechos de {rel} con hora y sin hora no son los mismos: {set(con_hora) ^ sin_hora}")
        hechos[rel] = con_hora
    return hechos


def instantes(hechos):
    """Los momentos en que se conoce algún hecho nuevo."""
    return sorted({t for filas in hechos.values() for t in filas.values() if t != SIEMPRE})


def escribir(hechos, hasta, destino):
    destino.mkdir(parents=True)
    for rel, filas in hechos.items():
        vistas = sorted(f for f, t in filas.items() if t <= hasta)
        (destino / f"{rel}.facts").write_text("".join("\t".join(f) + "\n" for f in vistas), encoding="utf-8")


def alcanzables(apps, inicio=(razonar.INICIO,)):
    """Los estados a los que se llega desde `inicio`: cada paso necesita todas sus precondiciones."""
    estados, cambio = set(inicio), True
    while cambio:
        cambio = False
        for a in apps.values():
            if a["conclusion"] not in estados and all(p in estados for p in a["pre"]):
                estados.add(a["conclusion"])
                cambio = True
    return estados


def razonar_en(hechos, corte, carpeta):
    """Los pasos posibles en un instante, después de comprobar que explican lo mismo que las reglas oficiales."""
    escribir(hechos, corte, carpeta / "facts")
    salidas = {}
    for nombre, reglas in (("posibles", POSIBLES), ("oficial", POSIBLES.parent / razonar.VERSIONES["v2"][0])):
        razonar.ejecutar(carpeta / "facts", carpeta / nombre, reglas)
        salidas[nombre] = razonar.aplicaciones(razonar.leer(carpeta / nombre))
    posibles, oficial = salidas["posibles"], salidas["oficial"]
    estados = alcanzables(posibles)
    desde_fuera = {i: a for i, a in posibles.items() if all(p in estados for p in a["pre"])}
    if desde_fuera != oficial:
        raise ValueError(f"En {corte} los pasos posibles y las reglas oficiales no coinciden: {sorted(set(desde_fuera) ^ set(oficial))}")
    return posibles, oficial


# ------------------------------------------------------------------ documento
def pasos_con_hora(por_corte):
    """[(ms, {id: aplicación})] en orden → la lista de pasos, con la hora desde la que se cumple cada uno."""
    pasos = {}
    for corte, apps in por_corte:
        for id_, a in sorted(apps.items()):
            if a["basis"] == "trivial":
                continue
            regla, *partes = id_.split("|")
            p = pasos.setdefault(id_, {"id": id_, "rule": a["rule"], **dict.fromkeys(("at", "source", "target", "account", "cve", "port")),
                                       **dict(zip(PARTES[regla], partes, strict=True)),
                                       "requires": a["pre"], "conclusion": a["conclusion"], "since": corte, "basis": [], "confirmed_by": []})
            apoyo = {"basis": a["basis"], "detail": a["detail"]}
            if not p["basis"] or {k: p["basis"][-1][k] for k in apoyo} != apoyo:
                p["basis"].append({"since": corte, **apoyo})
            vistas = {(c["kind"], c["ref"]) for c in p["confirmed_by"]}
            p["confirmed_by"] += [{"since": corte, **c} for c in a["confirmed"] if (c["kind"], c["ref"]) not in vistas]
        faltan = set(pasos) - set(apps)
        if faltan:
            raise ValueError(f"En {corte} desaparecen pasos que ya se cumplían: {sorted(faltan)}")
    for p in pasos.values():
        p["port"] = int(p["port"]) if p["port"] else None
    return sorted(pasos.values(), key=lambda p: (p["since"], p["id"]))


def fecha(ms):
    return datetime.fromtimestamp(ms / 1000, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def con_fechas(x):
    """Las horas del grafo van en milisegundos; en el documento, en ISO 8601 UTC, como en el resto de la API."""
    if isinstance(x, list):
        return [con_fechas(v) for v in x]
    if isinstance(x, dict):
        return {k: fecha(v) if k in ("since", "first_seen", "last_seen") else con_fechas(v) for k, v in x.items()}
    return x


def documento(escenario, dataset_id, contexto, pasos, cortes, ahora):
    horas = [x[k] for x in contexto["connections"] + contexto["incidents"] for k in ("first_seen", "last_seen")]
    # Una dirección del adversario solo se señala como tal cuando se conoce el primer incidente (lo decide quien lee).
    return {"scenario_id": escenario, "title": TITULOS.get(escenario, escenario), "dataset_id": dataset_id,
            "starts_at": fecha(min(cortes + horas)), "ends_at": fecha(max(cortes + horas)), "rules_version": "v2",
            "rules_sha256": razonar.huella("v2"), "computed_at": ahora.isoformat(timespec="seconds").replace("+00:00", "Z"),
            "moments": len(cortes), **con_fechas(contexto), "steps": con_fechas(pasos)}


def calcular(sesion, escenario, dataset_id, ahora=None):
    """El documento de un escenario y su resumen. Lanza si algo no cuadra con el razonador."""
    hechos = leer_hechos(sesion, escenario)
    cortes = instantes(hechos)
    contexto = {k: [dict(r) for r in sesion.run(q, e=escenario)] for k, q in CONTEXTO.items()}
    with tempfile.TemporaryDirectory(prefix="situacion-") as tmp, ThreadPoolExecutor(HILOS) as hilos:
        salidas = list(hilos.map(lambda c: razonar_en(hechos, c, Path(tmp) / str(c)), cortes))
    ultima = razonar.aplicaciones(razonar.leer(razonar.TRABAJO / escenario / "out-v2"))
    if salidas[-1][1] != ultima:
        raise ValueError(f"{escenario}: con todos los hechos no sale lo mismo que en la capa derivada; ejecuta antes el paso `rutas`")
    pasos = pasos_con_hora([(c, posibles) for c, (posibles, _) in zip(cortes, salidas)])
    doc = documento(escenario, dataset_id, contexto, pasos, cortes, ahora or datetime.now(timezone.utc))
    return doc, {"instantes": len(cortes), "pasos": len(pasos), "confirmados": sum(bool(p["confirmed_by"]) for p in pasos),
                 "incidentes": len(doc["incidents"]), "equipos": len(doc["devices"])}


def capa(escenario, doc):
    """La capa `situacion` para graph.cargar: un único nodo con el documento."""
    id_ = f"{escenario}/situation"
    return {"escenario": escenario, "capa": "situacion", "relaciones": [], "nodos": [{
        "id": id_, "labels": ["TfgObject", "Situation"], "props": {
            "id": id_, "escenario": escenario, "origen": "situacion", "title": doc["title"], "dataset_id": doc["dataset_id"],
            "starts_at": doc["starts_at"], "ends_at": doc["ends_at"], "devices": sum(d["monitored"] for d in doc["devices"]),
            "incidents": len(doc["incidents"]), "document": json.dumps(doc, ensure_ascii=False, sort_keys=True)}}]}


def main():
    from graph import pipeline
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("escenario", choices=pipeline.ESCENARIOS)
    t0 = time.time()
    r = pipeline.situacion(ap.parse_args().escenario)
    print(f"{r['escenario']}: {r['pasos']} pasos ({r['confirmados']} confirmados) en {r['instantes']} instantes, "
          f"{r['incidentes']} incidentes y {r['equipos']} equipos. {time.time() - t0:.0f} s.")


if __name__ == "__main__":
    main()
