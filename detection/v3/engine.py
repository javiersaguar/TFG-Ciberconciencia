"""Zenit v3. Selección por canal y correlación de descubrimiento sobre alertas de Sigma."""
from collections import defaultdict, deque
import hashlib

from detection.evaluator import evaluate_all
from pipeline.jobs.sink_campaigns import validar

# Los nombres de servicio de Sigma no son necesariamente el nombre Windows del canal.
CHANNELS = {
    "security": ("security",), "system": ("system",), "application": ("application",),
    "sysmon": ("microsoft-windows-sysmon/operational",),
    "powershell": ("windows powershell", "microsoft-windows-powershell/operational"),
    "windefend": ("microsoft-windows-windows defender/operational",),
    "wmi": ("microsoft-windows-wmi-activity/operational",),
    "taskscheduler": ("microsoft-windows-taskscheduler/operational",),
    "dns-client": ("microsoft-windows-dns-client/operational",),
    "bits-client": ("microsoft-windows-bits-client/operational",),
    "codeintegrity-operational": ("microsoft-windows-codeintegrity/operational",),
}


def eligible(service, channel):
    if not service:
        return True
    service = service.strip().casefold()
    channel = (channel or "").strip().casefold()
    # Otros servicios quedan restringidos al canal literal. El normalizador actual no los produce.
    return bool(channel) and channel in CHANNELS.get(service, (service,))


class Detector:
    def __init__(self, compiled):
        self.rules = tuple(compiled)
        self.by_channel = {}

    def detect(self, event):
        channel = (event.get("tfg") or {}).get("source_channel", "")
        if channel not in self.by_channel:
            self.by_channel[channel] = tuple(r for r in self.rules if eligible(r.rule.logsource.service, channel))
        return evaluate_all(self.by_channel[channel], event)


FAMILIES = {
    "red": {"T1016", "T1018", "T1046", "T1049", "T1135"},
    "identidades": {"T1033", "T1069", "T1087", "T1482"},
    "sistema": {"T1007", "T1057", "T1082", "T1083", "T1124", "T1518", "T1614"},
}


def family(alert):
    tags = {t.partition(".")[0] for t in alert["attack"]["technique_ids"]}
    found = [name for name, ids in FAMILIES.items() if ids & tags]
    return found[0] if len(found) == 1 else None


def discovery(alerts):
    """P4 por lotes. Primera ventana válida, consumo de la evidencia y reinicio sin solape."""
    groups = defaultdict(dict)
    for a in alerts:
        host = a["device"]["hostname"]
        ds = a["tfg"]["dataset_id"]
        if ds and host and family(a) and a["source_event"]["type_uid"] == 100701:
            groups[ds, host][a["alert_id"]] = a
    for (ds, host), items in sorted(groups.items()):
        window = deque()
        seen = set()
        for a in sorted(items.values(), key=lambda x: (x["time"], x["alert_id"])):
            while window and a["time"] - window[0]["time"] > 600_000:
                window.popleft()
            if a["event_hash"] in seen:
                continue
            seen.add(a["event_hash"])
            window.append(a)
            if (len(window) >= 3 and window[0]["time"] < window[-1]["time"]
                    and len({e["time"] for e in window}) >= 3
                    and len({family(e) for e in window}) >= 2
                    and len({e["rule_id"] for e in window}) >= 2):
                yield finding(ds, host, window)
                window.clear()


def finding(ds, host, rows):
    start, end = rows[0]["time"], rows[-1]["time"]
    uid = hashlib.md5(f"{ds}|P4|{host}|{rows[0]['alert_id']}".encode()).hexdigest()
    stages = {}
    tags = set()
    related = []
    for a in rows:
        stage = stages.setdefault(family(a), [])
        stage.append(a)
        tags.update(t for t in a["attack"]["technique_ids"] if t.partition(".")[0] in FAMILIES[family(a)])
        related.append(dict(uid=a["alert_id"], type="alert", time=a["time"], name=a["rule_title"]))
    title = "Descubrimiento combinado en un equipo"
    return validar(dict(
        class_uid=2004, type_uid=200401, activity_id=1, type_name="Detection Finding: Create",
        time=end, start_time=start, end_time=end, duration=end-start, severity_id=3,
        confidence_score=50, confidence_id=2, is_alert=True, message=title,
        metadata=dict(version="1.5.0", product=dict(name="Zenit", vendor_name="TFG")),
        resources=[dict(name=host, type="device")],
        finding_info=dict(uid=uid, title=title, types=["campaign"], related_events=related,
                          first_seen_time=start, last_seen_time=end, related_events_count=len(rows),
                          analytic=dict(uid="P4", name="P4_discovery", type_id=1, type="Rule"),
                          attacks=[dict(technique=dict(uid=t)) for t in sorted(tags)]),
        tfg=dict(pattern_id="P4", dataset_id=ds, devices=[dict(hostname=host, role="host")],
                 tactic_names=["discovery"], confidence_factors=dict(diversidad=0.3, repeticion=0.2),
                 metrics=dict(evidencias=len(rows), familias=len(stages)),
                 stages=[dict(order=i, name=k, count=len(v), first_seen_time=v[0]["time"],
                              last_seen_time=v[-1]["time"], evidence_uids=[a["alert_id"] for a in v])
                         for i, (k, v) in enumerate(stages.items(), 1)])))
