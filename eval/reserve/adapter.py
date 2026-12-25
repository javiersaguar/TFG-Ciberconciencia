"""APT3. Lectura pasiva de los dos exportadores Winlogbeat de OTRF, sin extraer el TAR."""
from collections import Counter
import csv
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import tarfile

from eval.check_apt3 import ARCHIVES, FOLDER
from eval.metrics import check
from pipeline.normalize.ocsf_common import event_time
from pipeline.normalize.registry import normalize, UnmappedEvent

WORK = Path("data/f7/apt3")
OUT = Path("eval/resultados/apt3")
CODE = Path("eval/reserve")
CASES = dict(zip(("caldera", "empire"), ARCHIVES, strict=True))
DATES = {"caldera": "2019-10-20", "empire": "2019-05-14"}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def content(value):
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, indent=2, allow_nan=False)+"\n").encode()


def table(rows):
    out = io.StringIO()
    writer = csv.DictWriter(out, list(rows[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return out.getvalue().encode()


def read_csv(path):
    with path.open() as f:
        return list(csv.DictReader(f))


def emit(path, raw, verify=False):
    if verify:
        check(str(path), raw == path.read_bytes(), True)
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)


def adapt(case, obj):
    w = obj["winlog"] if case == "caldera" else obj
    payload = w.get("event_data", w.get("user_data", {}))
    if not isinstance(payload, dict):
        raise ValueError("Contenido sin estructura de campos")
    stamp = obj["@timestamp"]
    if not stamp.endswith("Z"):
        raise ValueError("Fecha sin zona UTC")
    event = dict(payload)
    event.update(Channel=w["channel" if case == "caldera" else "log_name"].lower(),
                 EventID=int(w["event_id"]), Hostname=w["computer_name"],
                 RecordNumber=int(w["record_id" if case == "caldera" else "record_number"]),
                 SourceName=w.get("provider_name", w.get("source_name")), Message=obj.get("message"),
                 **{"@timestamp": stamp})
    if not event["Hostname"] or not event["Channel"] or not event_time(event)[0]:
        raise ValueError("Falta identidad o fecha")
    return event


def events(case):
    name = CASES[case]
    path = FOLDER/name
    check(name, sha(path), ARCHIVES[name][0])
    with tarfile.open(fileobj=io.BytesIO(path.read_bytes()[:-1]), mode="r|gz") as f:
        with f.extractfile(f.next()) as stream:
            for i, line in enumerate(stream, 1):
                yield i, adapt(case, json.loads(line))


def normalized(case, i, event):
    return normalize(event, dataset_id="APT3-"+case, ordinal=i)


def utc(ms):
    return datetime.fromtimestamp(ms/1000, timezone.utc).isoformat(timespec="milliseconds")


def profile(case, records):
    hosts, classes, rejected, times, dates = (Counter() for _ in range(5))
    identities, stamps = set(), []
    for i, event in records:
        host = event["Hostname"]
        key = host.lower(), event["Channel"], event["RecordNumber"]
        if key in identities:
            raise ValueError(f"Registro repetido {case} {i}")
        identities.add(key)
        ts, source = event_time(event)
        stamps.append(ts)
        hosts[host] += 1
        times[source] += 1
        dates[event["@timestamp"][:10]] += 1
        try:
            obj = normalized(case, i, event)
        except UnmappedEvent as exc:
            rejected[str(exc)] += 1
            continue
        check("fecha", obj["time"], ts)
        check("equipo", obj["device"]["hostname"], host)
        check("registro", obj["tfg"]["record_number"], event["RecordNumber"])
        classes[str(obj["class_uid"])] += 1
    check("balance", len(identities), classes.total()+rejected.total())
    return dict(lines=len(identities), first=utc(min(stamps)), last=utc(max(stamps)), hosts=hosts,
                classes=classes, normalized=classes.total(), rejected=rejected, clocks=times, dates=dates)
