"""Evidencia para la revisión de F7. Campos permitidos, sin órdenes ni rutas completas."""
import hashlib
import json
import re
import zipfile
from collections import Counter, defaultdict

from eval.metrics import check
from pipeline.load_atomics import ATOMIC_BASE, load_metadata_index
from pipeline.normalize.ocsf_common import event_time
from pipeline.normalize.registry import UnmappedEvent, normalize

# Conjunto cerrado para evitar nombres de usuario, escenarios, muestras Txxxx y rutas locales.
NAMES = set("""
powershell.exe pwsh.exe cmd.exe reg.exe bcdedit.exe wmic.exe dfserv.exe svchost.exe
services.exe explorer.exe iexplore.exe wmiprvse.exe lsass.exe csrss.exe wininit.exe
rundll32.exe notepad.exe esentutl.exe regsvr32.exe wsmprovhost.exe winlogon.exe
net.exe net1.exe taskhostw.exe conhost.exe spoolsv.exe mshta.exe system winrm.exe
control.exe sdclt.exe python.exe psexesvc.exe outlook.exe certutil.exe cscript.exe
dllhost.exe security sc.exe whoami.exe calc.exe wsmsvc.dll taskmgr.exe monitoringhost.exe
schtasks.exe fsutil.exe vssadmin.exe ntdsutil.exe fodhelper.exe cmstp.exe iertutil.dll
rubeus.exe sharpview.exe procdump.exe procdump64.exe mimikatz.exe comsvcs.dll
sharpdump.exe nanodump.x64.exe outflank-dumpert.exe processherpaderping.exe
""".split())
MARKERS = {
    "registro de tareas": ("\\taskcache\\",),
    "registro de arranque": ("\\currentversion\\run", "\\startup\\"),
    "configuración de servicio": ("\\currentcontrolset\\services\\",),
    "registro de errores": ("\\windows error reporting", "logevent"),
    "asociación de apertura": ("\\shell\\open\\command",),
    "configuración de inicio": ("bootstatuspolicy", "recoveryenabled", "safeboot"),
    "directorio temporal": ("\\temp\\",),
    "tipo de archivo de memoria": (".dmp",),
    "consulta de procesos": ("get-process", "win32_process", "tasklist"),
    "consulta de sistema": ("win32_operatingsystem", "get-computerinfo", "win32_computersystem"),
    "consulta de identidad": ("env:username", "whoami", "get-aduser", "get-adgroup"),
    "consulta de directorios": ("get-childitem",),
    "consulta de dominio": ("get-addomain", "get-adcomputer", "get-netdomain"),
    "sesión remota": ("pssession", "winrm"),
    "referencia a credenciales de sesión": ("sekurlsa", "mimikatz"),
    "referencia a tickets": ("kerberos", "krbtgt"),
    "uso de WMI": ("wmiinstance", "wmiclass"),
    "definición de tipos": ("add-type",),
    "gestión de trabajos": ("start-job", "stop-job"),
    "referencia al servicio de directorio": ("ntds.dit",),
    "copia": ("copy-item",),
    "certificados": ("get-pfx", "export-pfx"),
    "inicio de sesión": ("winlogon",),
    "configuración de auditoría": ("auditpol", "\\eventlog\\"),
    "usuario local": ("net user", "net.exe user"),
}
VALUE = set("sd index .netframework lsa winlogon environment wsman logevent delegateexecute debugger run userinit shell start imagepath".split())


def describe(event, alias):
    proc = event.get("process") or {}
    actor = event.get("actor") or {}
    misc = event.get("unmapped") or {}
    fields = []
    for label, obj in (("actor", actor.get("process")), ("padre", proc.get("parent_process")),
                       ("proceso", proc), ("archivo", event.get("file")), ("módulo", event.get("module"))):
        obj = obj or {}
        name = (obj.get("name") or obj.get("path") or (obj.get("file") or {}).get("path") or "").lower()
        if name:
            name = name.split("\\")[-1]
            fields.append(label+"="+(name if name in NAMES else alias("objeto", name)))
    for k in ("GrantedAccess", "AccessMask", "IntegrityLevel", "LogonType", "EventType"):
        v = str(misc.get(k, "")).lower()
        if re.fullmatch(r"0x[0-9a-f]{1,10}|[0-9]{1,2}|high|medium|low|system|setvalue|createkey|deletekey", v):
            fields.append(k+"="+v)
    key = str(misc.get("TargetObject") or misc.get("ObjectName") or "").lower()
    if key:
        leaf = key.split("\\")[-1]
        fields.append("valor="+(leaf if leaf in VALUE else alias("clave", key)))
        value = str(misc.get("Details") or "")
        if re.fullmatch(r"DWORD \(0x[0-9a-fA-F]{8}\)", value):
            fields.append(value)
    direction = (event.get("connection_info") or {}).get("direction_id")
    if direction in (1, 2):
        fields.append("entrante" if direction == 1 else "saliente")
    for endpoint in ("src_endpoint", "dst_endpoint"):
        net = event.get(endpoint) or {}
        if net.get("ip"):
            fields.append(endpoint+"="+alias("red", net["ip"]))
        if net.get("port") in (135, 389, 445, 443, 3389, 5985, 5986):
            fields.append(endpoint+" puerto="+str(net["port"]))
    text = " ".join(str(x or "") for x in (proc.get("cmd_line"), (event.get("script") or {}).get("script_content"),
                                           (event.get("file") or {}).get("path"), key)).lower()
    fields.extend(label for label, words in MARKERS.items() if any(word in text for word in words))
    return ", ".join(fields) or "Sin atributos compartibles"


def atomic_events(wanted, times, network):
    """Reconstruir solo las identidades necesarias siguiendo los ordinales de load_atomics."""
    meta, ordinal = load_metadata_index(), Counter()
    for path in sorted(ATOMIC_BASE.rglob("*.zip")):
        if "host" not in path.parts:
            continue
        ds = (meta.get(path.name) or {}).get("id") or f"ATOMIC-{path.stem[:40]}"
        if ds not in wanted:
            continue
        with zipfile.ZipFile(path) as archive:
            for name in sorted(n for n in archive.namelist() if n.endswith(".json")):
                with archive.open(name) as stream:
                    for line in stream:
                        if not line.strip():
                            continue
                        ordinal[ds] += 1
                        try:
                            raw = json.loads(line)
                        except json.JSONDecodeError:
                            continue
                        is_net = str(raw.get("EventID")) == "3" and str(raw.get("DestinationPort")) in {
                            "135", "445", "3389", "5985", "5986"}
                        if not is_net and event_time(raw)[0] not in times[ds] and not wanted[ds]["uid"]:
                            continue
                        try:
                            obj = normalize(raw, dataset_id=ds, ordinal=ordinal[ds])
                        except UnmappedEvent:
                            continue
                        if is_net and obj.get("class_uid") == 4001:
                            network.append((ds, obj["time"], obj["device"]["hostname"], json.dumps(obj, ensure_ascii=False)))
                        value = json.dumps(obj, ensure_ascii=False)
                        yield ds, hashlib.sha1(value.encode()).hexdigest(), obj


def event_uid(event):
    return "|".join(str(x) for x in (event["device"]["hostname"], event["tfg"]["source_channel"],
                                      event["tfg"]["record_number"]))


def originals(client, alerts, references):
    wanted = defaultdict(lambda: {"uid": set(), "hash": set()})
    times = defaultdict(set)
    for (ds, _), (key, ms) in alerts.items():
        wanted[ds]["hash"].add(key)
        times[ds].add(ms)
    for ds, uid in references:
        if "|" in uid:
            wanted[ds]["uid"].add(uid)
    records = {}

    def add(ds, key, obj):
        for kind, token in (("hash", key), ("uid", event_uid(obj))):
            if token in wanted[ds][kind]:
                if (ds, token) in records and records[ds, token] != obj:
                    raise ValueError("Identidad ambigua")
                records[ds, token] = obj

    sql = """SELECT dataset_id, lower(hex(SHA1(raw))) AS h, raw FROM tfg.events FINAL
        WHERE dataset_id IN {ds:Array(String)} AND (h IN {hashes:Array(String)} OR
        concat(device_hostname, '|', source_channel, '|', toString(record_number)) IN {uids:Array(String)})"""
    params = dict(ds=list(wanted), hashes=[h for v in wanted.values() for h in v["hash"]],
                  uids=[k for v in wanted.values() for k in v["uid"]])
    for ds, key, raw in client.query(sql, parameters=params).result_rows:
        add(ds, key, json.loads(raw))
    missing = {ds: keys for ds, keys in wanted.items()
               if any((ds, k) not in records for k in keys["uid"] | keys["hash"])}
    network = []
    for ds, key, obj in atomic_events(missing, times, network):
        add(ds, key, obj)
    return records, network


def collect(client):
    cases = client.query("""SELECT dataset_id, campaign_id, pattern_id, arraySort(related_event_uids)
        FROM tfg.campaigns_v2 FINAL ORDER BY campaign_id""").result_rows
    rows = client.query("""SELECT dataset_id, alert_id, event_hash, toUnixTimestamp64Milli(time),
        startsWith(dataset_id,'COMISET-REAL-v2-') AND dataset_id IN
        (SELECT dataset_id FROM tfg.verdad_datasets FINAL WHERE origen='fa_benigno') AS single
        FROM tfg.alerts_v2 FINAL WHERE single OR alert_id IN
        (SELECT arrayJoin(related_event_uids) FROM tfg.campaigns_v2 FINAL) ORDER BY dataset_id,alert_id""").result_rows
    alerts = {(ds, uid): (key, ms) for ds, uid, key, ms, _ in rows}
    singles = [(ds, uid, None, [uid]) for ds, uid, _, _, single in rows if single]
    check("población", (len(cases), len(singles)), (69, 48))
    records, network = originals(client, alerts, [(ds, uid) for ds, _, _, refs in cases for uid in refs])
    results = []
    for ds, cid, pattern, refs in list(cases) + singles:
        events, missing = {}, []
        for uid in refs:
            key = alerts.get((ds, uid), (uid, None))[0]
            if (ds, key) in records:
                events[key] = records[ds, key]
            else:
                missing.append(uid)
        if not events:
            raise ValueError("Caso sin evidencia " + cid)
        results.append((dict(dataset=ds, id=cid, pattern=pattern, refs=len(refs), missing=missing), events))
    return contextualize(client, results, network)


def contextualize(client, results, network):
    """Recuperar el contexto de red de TODOS los casos, sin consultar el patrón."""
    sql = """SELECT dataset_id, toUnixTimestamp64Milli(time), device_hostname, raw
        FROM tfg.events FINAL WHERE source_event_id=3 AND class_uid=4001
        AND dst_port IN (135,445,3389,5985,5986) AND dataset_id IN {ds:Array(String)}
        ORDER BY dataset_id,time,device_hostname,record_number"""
    groups = defaultdict(list)
    for case, events in results:
        times = [e["time"] for e in events.values()]
        hosts = {e["device"]["hostname"].lower() for e in events.values()}
        case["context"] = []
        groups[case["dataset"]].append((min(times)-60000, max(times)+60000, hosts, case))
    network.extend(client.query(sql, parameters={"ds": list(groups)}).result_rows)
    for ds, time, host, raw in sorted(network):
        for start, end, hosts, case in groups[ds]:
            if start <= time <= end and host.lower() in hosts:
                case["context"].append(json.loads(raw))
    return results
