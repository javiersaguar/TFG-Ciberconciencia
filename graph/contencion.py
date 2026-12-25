"""Casos resueltos con Soufflé para comprobar el simulador de contención del portal (24-12-2026).

El portal calcula en el navegador qué le queda al atacante después de cada medida, para que la respuesta sea
inmediata. Este módulo resuelve los mismos casos con graph/datalog/contencion.dl y los deja en un fichero que lee una
prueba del portal: si el cálculo del navegador se aparta de las reglas, la prueba falla.

Casos de cada escenario, en cada momento en que cambia algo de lo que se sabe del atacante:
  todas las parejas de medidas (aislar, restablecer y corregir);
  cada equipo supuesto como tomado, solo y con cada medida;
  cada incidente descartado, solo y con cada medida.

Uso (desde la raíz del repo, después de graph.situacion):
  .venv/bin/python -m graph.contencion
"""
import itertools
import json
import tempfile
from datetime import datetime
from pathlib import Path

from graph.datalog import razonar

REGLAS = Path(razonar.__file__).parent / "contencion.dl"
SALIDA = Path("frontend/src/dominio/contencion.casos.json")
SIN_PRECONDICION = razonar.INICIO              # las reglas de una sola precondición repiten la que siempre se cumple
ENTRADAS = ("paso", "paso_en", "paso_entre", "paso_cuenta", "paso_cve", "confirma", "incidente", "incidente_equipo", "interno",
            "caso", "descartado", "supuesto", "aislado", "restablecida", "corregida")
RELACION = {"aislar": "aislado", "cuenta": "restablecida", "parche": "corregida"}


def ms(fecha):
    return round(datetime.fromisoformat(fecha.replace("Z", "+00:00")).timestamp() * 1000)


def hechos(doc):
    """El escenario como hechos. Los números de Soufflé son de 32 bits: las horas van en milisegundos desde el inicio."""
    t0 = ms(doc["starts_at"])
    h = {k: set() for k in ENTRADAS}
    for p in doc["steps"]:
        pre = [*p["requires"], SIN_PRECONDICION][:2]
        h["paso"].add((p["id"], p["rule"], p["conclusion"], *pre, ms(p["since"]) - t0))
        if p["at"]:
            h["paso_en"].add((p["id"], p["at"]))
        if p["source"]:
            h["paso_entre"].add((p["id"], p["source"], p["target"]))
        if p["account"]:
            h["paso_cuenta"].add((p["id"], p["account"]))
        if p["cve"]:
            h["paso_cve"].add((p["id"], p["cve"]))
        h["confirma"].update((p["id"], c["kind"], c["ref"], ms(c["since"]) - t0) for c in p["confirmed_by"])
    for i in doc["incidents"]:
        h["incidente"].add((i["incident_id"], ms(i["last_seen"]) - t0))
        h["incidente_equipo"].update((i["incident_id"], d["name"]) for d in i["devices"])
    h["interno"] = {(d["name"],) for d in doc["devices"] if d["zone_kind"] == "interna"}
    return h


def momentos(doc):
    """Los instantes en que cambia lo que se sabe del atacante, y el final del escenario."""
    horas = {i["last_seen"] for i in doc["incidents"]} | {c["since"] for p in doc["steps"] for c in p["confirmed_by"]}
    return sorted(horas | {doc["ends_at"]})


def medidas(doc):
    return ([("aislar", d["name"]) for d in doc["devices"] if d["zone_kind"] == "interna"]
            + [("cuenta", a["name"]) for a in doc["accounts"]]
            + [("parche", v) for v in sorted({v["cve"] for v in doc["vulnerabilities"]})])


def casos(doc):
    todas = medidas(doc)
    sueltas = [()] + [(m,) for m in todas]
    for t in momentos(doc):
        for m in sueltas + list(itertools.combinations(todas, 2)):
            yield {"momento": t, "medidas": m, "supuesto": None, "descartado": None}
        for m in sueltas:
            for tipo, h in todas:
                if tipo == "aislar":
                    yield {"momento": t, "medidas": m, "supuesto": h, "descartado": None}
            for i in doc["incidents"]:
                if i["last_seen"] <= t:
                    yield {"momento": t, "medidas": m, "supuesto": None, "descartado": i["incident_id"]}


def resolver(doc, lista):
    """[(establecido, alcanza)] de cada caso, con Soufflé."""
    t0, h = ms(doc["starts_at"]), hechos(doc)
    for n, c in enumerate(lista):
        h["caso"].add((n, ms(c["momento"]) - t0))
        for tipo, valor in c["medidas"]:
            h[RELACION[tipo]].add((n, valor))
        if c["supuesto"]:
            h["supuesto"].add((n, c["supuesto"]))
        if c["descartado"]:
            h["descartado"].add((n, c["descartado"]))
    with tempfile.TemporaryDirectory(prefix="contencion-") as tmp:
        entrada, salida = Path(tmp) / "facts", Path(tmp) / "out"
        entrada.mkdir()
        for rel, filas in h.items():
            (entrada / f"{rel}.facts").write_text("".join("\t".join(map(str, f)) + "\n" for f in sorted(filas)), encoding="utf-8")
        razonar.ejecutar(entrada, salida, REGLAS)
        rel = razonar.leer(salida)
    estados = {k: [set() for _ in lista] for k in ("establecido", "alcanza")}
    for k, por_caso in estados.items():
        for n, estado in rel[k]:
            por_caso[int(n)].add(estado)
    return list(zip(estados["establecido"], estados["alcanza"]))


def compacto(doc):
    """Los casos de un escenario con índices en lugar de textos: son cientos y el fichero se versiona."""
    lista = list(casos(doc))
    resueltos = resolver(doc, lista)
    horas, todas = momentos(doc), medidas(doc)
    estados = sorted(set().union(*(a | b for a, b in resueltos)))
    filas = [[horas.index(c["momento"]), [todas.index(m) for m in c["medidas"]], c["supuesto"], c["descartado"],
              sorted(map(estados.index, tiene)), sorted(map(estados.index, alcanza))]
             for c, (tiene, alcanza) in zip(lista, resueltos)]
    return {"scenario_id": doc["scenario_id"], "momentos": horas, "medidas": todas, "estados": estados, "casos": filas}


def main():
    from graph.pipeline import DATOS, ESCENARIOS
    bloques = []
    for e in ESCENARIOS:
        c = compacto(json.loads((DATOS / f"situacion-{e}.json").read_text(encoding="utf-8")))
        cabecera = ", ".join(f"{json.dumps(k)}: {json.dumps(c[k], ensure_ascii=False)}" for k in c if k != "casos")
        filas = ",\n".join(json.dumps(f, separators=(",", ":")) for f in c["casos"])
        bloques.append(f'{{{cabecera}, "casos": [\n{filas}\n]}}')
        print(f"{e}: {len(c['casos'])} casos en {len(c['momentos'])} momentos")
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_text("[\n" + ",\n".join(bloques) + "\n]\n", encoding="utf-8")
    print(f"{SALIDA}: {SALIDA.stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()
