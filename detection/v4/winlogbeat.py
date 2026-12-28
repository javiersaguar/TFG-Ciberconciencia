"""De un documento de Winlogbeat 7 a un registro con los nombres de campo de Windows. Es el formato de DEDALE y SOCBED."""
from detection.v4.registro import SYSMON, de_sysmon

NIVEL = {"critical": 1, "error": 2, "warning": 3, "information": 4, "verbose": 5}
AUDITORIA = {"Audit Failure": "0x8010000000000000", "Audit Success": "0x8020000000000000"}


def aplanar(documento):
    registro = documento["winlog"]
    datos = {k: v for parte in ("user_data", "event_data") for k, v in (registro.get(parte) or {}).items()}
    if registro["channel"].lower() == SYSMON:
        # El módulo de Sysmon de Winlogbeat se lleva los campos a ECS. El mensaje los conserva todos.
        datos = de_sysmon(documento.get("message")) | datos
    mensaje = documento.get("message")
    if mensaje and mensaje.endswith("\nUser Data:"):   # Winlogbeat recorta el final, y el 4103 de PowerShell se lee del mensaje
        mensaje += "\n"
    palabras = next((AUDITORIA[p] for p in registro.get("keywords") or () if p in AUDITORIA), None)
    return {**datos, "EventID": int(registro["event_id"]), "Channel": registro["channel"], "Hostname": registro["computer_name"],
            "SourceName": registro.get("provider_name"), "TimeCreated": documento["@timestamp"],
            "RecordNumber": registro.get("record_id"), "Message": mensaje, "Keywords": palabras,
            "Level": NIVEL.get((documento.get("log") or {}).get("level"))}
