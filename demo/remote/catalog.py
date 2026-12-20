"""Construye recorridos narrados con datos precalculados. Sin acceso a los servicios."""
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PATTERN = {"P1": "Indicios de acceso a credenciales", "P2": "Movimiento lateral",
           "P3": "Escalada de privilegios"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def point(title, detail, hosts="", tag="Contexto", time=""):
    return dict(title=title, detail=detail, hosts=hosts, tag=tag, time=time)


def catalog(root=ROOT):
    cases = {}

    def add(key, title, group, source, steps):
        cases[key] = dict(id=key, title=title, group=group, source=source, steps=steps)

    # La sesión incompleta o antigua nunca se convierte en un caso verificado.
    for path in sorted(root.glob("data/demo/d1*/result.json"), reverse=True):
        if not path.with_name("view.json").is_file():
            continue
        result = read(path)
        if result.get("status") != "verified" or result.get("patterns") != ["P3", "P1", "P2", "P1"]:
            continue
        view = read(path.with_name("view.json"))
        cards = view["campaigns"]
        if len(cards) != 4 or not cards[-1]["exclude_from_automatic_response"]:
            continue
        src = "DMEVALS · D1 verificado · " + result["sha256"][:8]
        intro = point("Comienza el cierre de facturación", "Ventas registra pedidos. Finanzas necesita seguir trabajando.", "SCRANTON · NASHUA")
        # Asociar solo pruebas que citan el identificador de campaña. Sin cuentas ni IP.
        graph = path.parent / "graph/derivada-apt29-day1-v2.json"
        proofs = []
        if graph.exists():
            for node in read(graph)["nodos"]:
                if "AttackPath" not in node["labels"]:
                    continue
                props = node["props"]
                steps = json.loads(props["steps_json"])
                refs = {item["ref"] for step in steps for item in step["confirmed"] if item["kind"] == "campana"}
                proofs.append((refs, dict(asset=props["asset"], hosts=props["hosts"],
                                           confirmed=props["confirmed_steps"], total=props["steps"])))
        hits = []
        for c in cards:
            msg = (f'{c["evidence_count"]} evidencias · Confianza {c["confidence"]}/100 · '
                   f'Prioridad previa {c["score_before_review"]:.4f}')
            hit = point(PATTERN[c["pattern"]], msg, " → ".join(c["hosts"]), c["pattern"], c["start_utc"][11:19])
            hit["finding"] = {k:c[k] for k in ("id", "confidence", "coverage", "evidence_count", "stages",
                "score_before_review", "factors", "missing", "exclude_from_automatic_response")}
            # No anticipar en P3 o P1 el destino del salto posterior.
            if c["pattern"] == "P2":
                hit["finding"]["routes"] = [proof for refs, proof in proofs if c["id"] in refs]
            hits.append(hit)
        review = point("Falso positivo en Finanzas", cards[-1]["note"] + " Excluido de la respuesta automática.",
                       "NASHUA", "Revisión")
        priority = point("El salto exige atención primero", "P2 encabeza la lista. Investigar los dos puestos y mantener visible la revisión de NASHUA.",
                         "SCRANTON → NASHUA", "Prioridad")
        add("C01", "De Ventas a Finanzas", "Campañas", src, [intro, *hits, review, priority])
        for i, question in enumerate(["¿Qué refuerza la elevación de privilegios?",
                                      "¿Qué evidencia justifica investigar el puesto?",
                                      "¿Qué dos equipos hay que revisar?"]):
            c = cards[i]
            explanation = point("Evidencia agrupada", " → ".join(s.replace("_", " ") for s in c["stages"]),
                                hits[i]["hosts"], "Etapas")
            add(f"H0{i+1}", hits[i]["title"], "Investigación", src,
                [point("Pregunta del analista", question), hits[i], explanation])
        add("H04", "Antes del salto", "Investigación", src, [intro, *hits[:2],
            point("Punto de decisión", "Con estas pistas, ¿qué revisarías ahora? El análisis se detiene aquí.", "SCRANTON")])
        add("H05", "Rutas hacia activos críticos", "Investigación", src,
            [point("Lectura del grafo", view["warning"], tag="Grafo")] + [
                point(r["activo"], f'{r["confirmados"]} de {r["pasos"]} pasos respaldados por el motor antes de la revisión.',
                      tag="Ruta · " + " / ".join(r["criterios"])) for r in view["routes_before_review"]])
        add("H06", "El falso positivo de NASHUA", "Investigación", src, [hits[2], hits[3], review])
        break

    path = root / "data/graph/inventario-apt29-day2.json"
    if path.exists():
        campaigns = sorted([n["props"] for n in read(path)["nodos"] if "Campaign" in n["labels"]],
                           key=lambda p: p["first_seen"])
        steps = [point(PATTERN[c["pattern_id"]], f'Confianza {c["confidence"]}/100 · ' +
                       " → ".join(s.replace("_", " ") for s in c["stages"]),
                       c["title"].split(" en ")[-1].removeprefix("Movimiento lateral ").replace(".dmevals.local", "").replace("->", "→"),
                       c["pattern_id"], datetime.fromtimestamp(c["first_seen"]/1000, timezone.utc).strftime("%H:%M:%S"))
                 for c in campaigns]
        if steps:
            add("C02", "Dos saltos desde UTICA", "Campañas", "APT29 día 2 · Inventario histórico v2", steps)

    path = root / "data/fa/20261108-vm-lab-live/cep/RESULTS.json"
    if path.exists():
        vm = read(path)
        for key, suffix, title in [("B01", "base", "Jornada sin ataque"), ("V08", "ataque", "Sesión de pruebas en Windows")]:
            def total(table):
                return sum(int(a["n"]) for a in vm[table] if a["dataset_id"].endswith("-" + suffix))
            add(key, title, "Laboratorio", "VM propia · Histórico CEP", [
                point("Actividad de Windows", f'{total("events")} eventos normalizados en el equipo de prueba.', "TFGCIBER"),
                point("Reglas Sigma", f'{total("alerts")} alertas. ¿Cuántas llegan a formar campaña?', tag="Alertas"),
                point("Resultado de la correlación", f'{total("campaigns")} campañas. Una alerta aislada no demuestra un ataque.', tag="Revisión")])

    names = ["LogonPasswords", "ProcDump", "Comsvcs", "Out-Minidump", "SharpDump", "Outflank", "NanoDump"]
    path = root / "eval/portal/p1-campanas.jsonl"
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            r = json.loads(line)
            if not r["dataset"].startswith("LSASS_campaign_"):
                continue
            i = int(r["dataset"][-2:])
            add(f"V{i:02}", f"LSASS · {names[i-1]}", "Variantes", "OTRF · Histórico SQL P1", [
                point("Inicio de la ventana", "Examinar la actividad del puesto en su laboratorio original.",
                      r["host"].split(".")[0], "Captura", r["inicio"][11:19]),
                point("Contexto y evidencia", f'{r["alertas_absorbidas"]} alertas en la ventana. {r["evidencia_p1"]} evidencias de P1.',
                      tag="P1", time=r["fin"][11:19]),
                point("Revisión manual", "Falso positivo. El detector agrupó actividad ajena al robo." if i == 1 else
                      f'Confianza histórica {round(r["confianza"]*100)}/100. Revisar evidencia antes de actuar.', tag="Revisión")])
    # Ejercicios de mesa, sin ejecutor y sin alterar el estado de D1.
    for key, title, initial, options, feedback in [
        ("R01", "Contención con aprobación", "Hay indicios en Ventas. Un salto a Finanzas ya se ha registrado.",
         ["Aislar solo el puesto afectado y revisar Finanzas", "Detener el directorio de toda la empresa"],
         ["Medida acotada. Mantén abierta la investigación del destino.",
          "El impacto afectaría a todos los departamentos. Justifica primero esa interrupción."]),
        ("R02", "Una regla ante un falso positivo", "El detector señala acceso a credenciales. La revisión manual lo ha descartado.",
         ["Aplicar la medida por su puntuación", "Excluir el caso y registrar el motivo"],
         ["La puntuación previa no incorpora la revisión. El aislamiento sería innecesario.",
          "La exclusión preserva el servicio y deja trazabilidad."]),
        ("R03", "Fallo al comprobar el aislamiento", "Tras la contención simulada, el equipo de control también pierde servicio.",
         ["Dar el incidente por cerrado", "Revertir y comprobar los dos puestos"],
         ["El control falló. No se ha demostrado una contención selectiva.",
          "Verificar la recuperación y conservar las pruebas del fallo."]),
    ]:
        add(key, title, "Decisiones", "DMEVALS · Ficción sin telemetría", [
            point("Situación inicial", initial, tag="Supuesto"),
            point("¿Qué decisión tomarías?", "Elige en el mando. Ninguna opción aplica cambios.", tag="Decisión")
            | {"options": options, "feedback": feedback},
            point("Análisis de la decisión", "", tag="Debate")])
    for key, title, asset, risk, question in [
        ("F01", "Pérdida de fórmulas", "I+D", "Accesos atípicos a la biblioteca de fórmulas.", "¿Qué permisos revisarías sin detener al equipo investigador?"),
        ("F02", "Interrupción de planta", "Producción", "Una estación pierde la conexión con el supervisor.", "¿Cómo verificarías la continuidad de la línea?"),
        ("F03", "Copias en riesgo", "Recuperación", "El inventario indica que la última copia no se ha validado.", "¿Cómo comprobarías que la restauración es viable?"),
        ("F04", "Identidad compartida", "TI", "Una cuenta figura activa en dos sedes a la vez.", "¿Qué evidencia independiente pedirías antes de bloquearla?"),
        ("F05", "Pico de actividad", "Operaciones", "La cola de eventos crece al cambiar de turno.", "¿Qué medirías para distinguir retrasos de pérdidas?")]:
        add(key, title, "Ejercicios", "Helios · Ficción sin telemetría", [
            point("Aviso de negocio", risk, asset, "Supuesto"),
            point("Decisión del equipo", question, asset, "Debate"),
            point("Cierre del ejercicio", "Anota evidencia, coste y condición de reversión. No se ha ejecutado ninguna acción.", asset, "Debate")])
    return cases
