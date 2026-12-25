"""Pruebas de las evidencias de un incidente, sin bases de datos."""
import json
from datetime import datetime, timezone

from api import evidencias

FECHA = datetime(2020, 5, 2, 8, 4, 25, tzinfo=timezone.utc)


def alerta(regla, evento=1, tipo="Process Activity: Launch", nivel="high", hash_="h1", usuario="", programa="", **campos):
    return {"alert_id": f"{hash_}-{regla}", "event_hash": hash_, "time": FECHA, "rule_id": regla, "rule_title": f"Regla {regla}",
            "rule_level": nivel, "rule_status": "test", "technique_ids": ["T1003"], "device_hostname": "PC1", "actor_user_name": usuario,
            "actor_process_name": programa, "src_type_name": tipo, "src_channel": "sysmon", "src_event_id": evento,
            "matched_fields": json.dumps(campos)}


def test_las_reglas_del_mismo_evento_son_un_solo_hecho():
    h = evidencias.evento([alerta("b", nivel="medium", **{"process.cmd_line": "m.exe sekurlsa::logonpasswords"}),
                           alerta("a", nivel="critical", usuario="LAB\\ana", **{"process.file.path": "C:\\m.exe"})])
    assert (h["action"], h["user"], h["process"], h["command"]) == (
        "process_started", "LAB\\ana", "C:\\m.exe", "m.exe sekurlsa::logonpasswords")
    assert h["rule_ids"] == ["a", "b"] and h["alert_count"] == 2          # primero la más grave


def test_el_evento_original_manda_y_descubre_un_programa_renombrado():
    crudo = {"process": {"name": "m.exe", "cmd_line": "m.exe exit", "file": {"path": "C:\\Windows\\m.exe"}, "user": {"name": "LAB\\ana"},
                         "parent_process": {"file": {"path": "C:\\wsmprovhost.exe"}}}, "unmapped": {"OriginalFileName": "mimikatz.exe"}}
    h = evidencias.evento([alerta("a", **{"process.cmd_line": "cortado"})], json.dumps(crudo))
    assert (h["command"], h["original_name"], h["parent"]) == ("m.exe exit", "mimikatz.exe", "C:\\wsmprovhost.exe")


def test_renombrado_no_confunde_variantes_del_mismo_programa():
    r = evidencias.renombrado
    assert r("C:\\x\\procdump64.exe", "procdump") is None and r("schtasks.exe", "sctasks.exe") is None
    assert r("cmd.exe", "Cmd.Exe") is None and r("x.exe", "-") is None and r(None, "mimikatz.exe") is None
    assert r("C:\\svchost.exe", "WEXTRACT.EXE            .MUI") == "WEXTRACT.EXE"


def test_cada_tipo_de_evento_dice_sobre_que_se_actua():
    lsass = evidencias.evento([alerta("a", 10, "Process Activity: Open", programa="m.exe",
                                      **{"process.file.path": "C:\\lsass.exe", "unmapped.GrantedAccess": "0x1010"})])
    assert (lsass["action"], lsass["process"], lsass["target"], lsass["detail"]) == ("process_opened", "m.exe", "C:\\lsass.exe", "0x1010")
    registro = evidencias.evento([alerta("a", 13, "Registry Activity (unmapped in OCSF core)",
                                         **{"unmapped.TargetObject": "HKLM\\Run\\x", "unmapped.Details": "calc.exe"})])
    assert (registro["action"], registro["target"], registro["detail"]) == ("registry_changed", "HKLM\\Run\\x", "calc.exe")
    guion = evidencias.evento([alerta("a", 4103, "Script Activity: Execute", _palabras_clave="['kerberos::golden', 'sekurlsa::']")])
    assert (guion["action"], guion["detail"]) == ("script_run", "kerberos::golden, sekurlsa::")


def test_una_conexion_dice_a_donde_va():
    crudo = {"type_name": "Network Activity: Open", "dst_endpoint": {"ip": "10.0.0.9", "port": 443}, "actor": {"process": {"name": "a.exe"}}}
    h = evidencias.evento([alerta("a", 3, "Network Activity: Open")], json.dumps(crudo))
    assert (h["action"], h["process"], h["target"]) == ("connection", "a.exe", "10.0.0.9:443")


def test_un_texto_muy_largo_se_corta_y_se_dice():
    h = evidencias.evento([alerta("a", **{"process.cmd_line": "x" * 5000})])
    assert h["command"].endswith(" […]") and len(h["command"]) == evidencias.TOPE + 4


def test_reunir_ordena_cuenta_lo_que_falta_y_conserva_la_autoria():
    crudo = {"type_name": "Script Activity: Execute", "script": {"script_content": {"value": "whoami"}}, "tfg": {"ps_indicators": ["-enc"]},
             "unmapped": {"ContextInfo": "  Host Name = x\r\n        User = LAB\\ana\r\n  Shell ID = y"}}
    suelto = {"time": FECHA.replace(second=1), "device_hostname": "PC1", "source_channel": "powershell", "source_event_id": 4104,
              "record_number": 7, "raw": json.dumps(crudo)}
    r = evidencias.reunir("i", ["h1-a", "h1-b", "PC1|powershell|7", "perdido"], [alerta("a"), alerta("b", nivel="low")], {}, [suelto],
                          {"a": {"description": "Qué busca", "false_positives": ["Administradores"], "author": "Ana"}},
                          {"a": {"alerts": 9, "datasets": 2}})
    assert [(h["kind"], h["evidence_id"]) for h in r["items"]] == [("event", "PC1|powershell|7"), ("alert", "h1")]
    assert (r["items"][0]["command"], r["items"][0]["user"], r["items"][0]["detail"]) == ("whoami", "LAB\\ana", "-enc")
    assert r["unresolved"] == 1
    assert (r["rules"][0]["author"], r["rules"][0]["datasets"]) == ("Ana", 2)
    assert r["rules"][1]["false_positives"] == [] and r["rules"][1]["alerts"] == 0        # una regla que ya no está en el catálogo
