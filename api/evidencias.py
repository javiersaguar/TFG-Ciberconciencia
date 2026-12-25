"""De las alertas de un incidente a lo que pasó en cada equipo (portal, 24-12-2026). Sin bases de datos.

Un mismo evento puede hacer saltar varias reglas, y cada alerta guarda solo los campos que miró la suya. Aquí se junta
todo lo que se sabe de cada evento: qué se hizo, quién, con qué programa y sobre qué. Si el evento original sigue
guardado, manda; si no, se reconstruye con los campos de las alertas. Todo sale de la telemetría y es contenido del
atacante: quien lo enseñe debe tratarlo como texto, nunca como código.
"""
import collections
import json
import re

TOPE = 1200                    # una línea de comandos o un script más largos no se leen: se cortan y se dice
NIVEL = {"critical": 0, "high": 1, "medium": 2, "low": 3, "informational": 4}
# Tipo de evento normalizado y número de evento de Windows → qué se hizo.
ACCIONES = {"Process Activity: Launch": "process_started", "Process Activity: Open": "process_opened",
            "Module Activity: Load": "module_loaded", "File System Activity: Create": "file_written",
            "Script Activity: Execute": "script_run", "Network Activity: Open": "connection"}
POR_EVENTO = {4656: "process_opened", 4663: "process_opened", 12: "registry_changed", 13: "registry_changed", 14: "registry_changed"}
CAMPOS = ("user", "process", "original_name", "parent", "command", "target", "detail")


def corta(texto):
    texto = str(texto).strip() if texto is not None else ""
    if texto in ("", "-", "None"):
        return None
    return texto if len(texto) <= TOPE else texto[:TOPE].rstrip() + " […]"


def palabras(valor):
    """El texto que hizo saltar una regla de palabras clave. Se guarda como la lista de Python que lo encontró."""
    return re.findall(r"'((?:[^'\\]|\\.)*)'", valor or "")


def accion(evento, tipo):
    return POR_EVENTO.get(evento) or ACCIONES.get(tipo, "other")


def renombrado(programa, original):
    """El nombre con el que se compiló el programa, si no es el del fichero: `m.exe` es en realidad mimikatz.exe."""
    raiz = lambda n: re.sub(r"\.(exe|dll|mui)$", "", re.sub(r"\s*\.mui$", "", n.strip().lower()))
    if not programa or not corta(original):
        return None
    actual, nombre = raiz(re.split(r"[\\/]", programa)[-1]), raiz(original)
    if (actual, nombre) == ("schtasks", "sctasks"):        # el propio Windows lo lleva así escrito
        return None
    return None if actual.startswith(nombre) else re.sub(r"\s*\.mui$", "", original.strip(), flags=re.I)


def de_crudo(raw, hecho):
    """Lo que dice el evento original."""
    dentro = lambda *ruta: _dentro(raw, ruta)
    autor = dentro("actor", "process", "file", "path") or dentro("actor", "process", "name")
    r = {"user": dentro("process", "user", "name") or dentro("actor", "user", "name"), "process": autor}
    if hecho == "process_started":
        r["process"] = dentro("process", "file", "path") or dentro("process", "name")
        r["original_name"] = renombrado(r["process"], dentro("unmapped", "OriginalFileName"))
        r["parent"] = dentro("process", "parent_process", "file", "path") or dentro("process", "parent_process", "name")
        r["command"] = dentro("process", "cmd_line")
    elif hecho == "process_opened":
        r["target"] = dentro("process", "file", "path") or dentro("process", "name")
        r["detail"] = dentro("unmapped", "GrantedAccess")
    elif hecho == "module_loaded":
        r["target"] = dentro("module", "file", "path")
    elif hecho == "registry_changed":
        r["target"], r["detail"] = dentro("unmapped", "TargetObject"), dentro("unmapped", "Details")
    elif hecho == "file_written":
        r["target"] = dentro("file", "path")
    elif hecho == "script_run":
        r["command"] = dentro("script", "script_content")
        r["detail"] = ", ".join(dentro("tfg", "ps_indicators") or [])
        contexto = dentro("unmapped", "ContextInfo") or ""
        quien = re.search(r"^\s*User = (\S.*?)\s*$", contexto, re.M)
        r["user"] = r["user"] or (quien.group(1) if quien else None)
    elif hecho == "connection":
        destino, puerto = dentro("dst_endpoint", "ip"), dentro("dst_endpoint", "port")
        r["target"] = f"{destino}:{puerto}" if destino else None
    return {k: corta(v) for k, v in r.items()}


def _dentro(raw, ruta):
    for clave in ruta:
        raw = raw.get(clave) if isinstance(raw, dict) else None
    return raw.get("value") if isinstance(raw, dict) else raw


def de_alertas(alertas, hecho):
    """Lo que se puede saber del evento por los campos que miraron las reglas."""
    campos = {}
    for a in alertas:
        for k, v in json.loads(a["matched_fields"]).items():
            campos.setdefault(k, v)
    primero = lambda *claves: next((corta(campos[k]) for k in claves if corta(campos.get(k))), None)
    de_todas = lambda columna: corta(next((a[columna] for a in alertas if a[columna]), None))
    autor = primero("actor.process.file.path") or de_todas("actor_process_name")
    r = {"user": primero("process.user.name") or de_todas("actor_user_name"), "process": autor,
         "parent": primero("process.parent_process.file.path"), "command": primero("process.cmd_line")}
    if hecho == "process_started":
        r["process"] = primero("process.file.path") or autor
    elif hecho == "process_opened":
        r["target"], r["detail"] = primero("process.file.path"), primero("unmapped.GrantedAccess")
    elif hecho == "module_loaded":
        r["target"] = primero("module.file.path")
    elif hecho == "registry_changed":
        r["target"], r["detail"] = primero("unmapped.TargetObject"), primero("unmapped.Details")
    elif hecho == "file_written":
        r["target"] = primero("file.path")
    elif hecho == "script_run":
        r["detail"] = corta(", ".join(dict.fromkeys(palabras(campos.get("_palabras_clave")))))
    return r


def hecho(base, sabido, alertas=()):
    """Un hecho de la respuesta. `sabido` va de lo más fiable a lo menos: el primero que tenga un dato manda."""
    reglas = list(dict.fromkeys(a["rule_id"] for a in alertas))
    return {**base, "kind": "alert" if alertas else "event",
            **{c: next((s[c] for s in sabido if s.get(c)), None) for c in CAMPOS},
            "rule_ids": reglas, "alert_count": len(alertas)}


def evento(alertas, crudo=None):
    """Las alertas de un mismo evento, en un solo hecho."""
    alertas = sorted(alertas, key=lambda a: (NIVEL.get(a["rule_level"], 9), a["rule_title"], a["rule_id"]))
    a = alertas[0]
    que = accion(a["src_event_id"], a["src_type_name"])
    base = {"evidence_id": a["event_hash"], "at": a["time"], "device": a["device_hostname"], "action": que,
            "channel": a["src_channel"], "event_id": a["src_event_id"]}
    return hecho(base, [*([de_crudo(json.loads(crudo), que)] if crudo else []), de_alertas(alertas, que)], alertas)


def suelto(e):
    """Un evento que el patrón usa directamente, sin que haya saltado ninguna regla (los scripts de PowerShell de P3)."""
    raw = json.loads(e["raw"])
    que = accion(e["source_event_id"], raw.get("type_name"))
    base = {"evidence_id": f"{e['device_hostname']}|{e['source_channel']}|{e['record_number']}", "at": e["time"],
            "device": e["device_hostname"], "action": que, "channel": e["source_channel"], "event_id": e["source_event_id"]}
    return hecho(base, [de_crudo(raw, que)])


def reunir(incidente, uids, alertas, crudos, eventos, reglas, prevalencia):
    """La respuesta de la API: los hechos por orden, las reglas que saltaron y cuántas evidencias no tienen detalle."""
    por_evento = collections.defaultdict(list)
    for a in alertas:
        por_evento[a["event_hash"]].append(a)
    hechos = [evento(v, crudos.get(h)) for h, v in por_evento.items()] + [suelto(e) for e in eventos]
    hechos.sort(key=lambda h: (h["at"], h["evidence_id"]))
    encontrados = {a["alert_id"] for a in alertas} | {h["evidence_id"] for h in hechos if h["kind"] == "event"}
    titulo = {a["rule_id"]: a for a in alertas}
    catalogo = []
    for id_ in sorted(titulo, key=lambda i: (NIVEL.get(titulo[i]["rule_level"], 9), titulo[i]["rule_title"])):
        a, r, p = titulo[id_], reglas.get(id_), prevalencia.get(id_, {"alerts": 0, "datasets": 0})
        catalogo.append({"rule_id": id_, "title": a["rule_title"], "level": a["rule_level"], "status": a["rule_status"] or "",
                         "description": r["description"] if r else "", "false_positives": r["false_positives"] if r else [],
                         "author": r["author"] if r else "", "technique_ids": a["technique_ids"], **p})
    return {"incident_id": incidente, "items": hechos, "rules": catalogo, "unresolved": len(set(uids) - encontrados)}
