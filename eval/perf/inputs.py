"""Referencias de P10. Solo SELECT en el servidor histórico, sin eventos en los resultados públicos."""
import hashlib
import json
from collections import Counter
from pathlib import Path
from zlib import crc32

import numpy as np

from eval.apt29_reference import DAYS
from eval.metrics import check
from eval.run_evaluation import digest
from eval.substeps import connect
from pipeline.jobs.normalize_job import clave_particion
from pipeline.normalize.ocsf_common import event_time
from pipeline.normalize.registry import normalize, UnmappedEvent
from pipeline.replay_dataset import build_key

ROOT = Path("data/f7/p10")
RAW = "raw.host.windows"
NORM = "norm.events"
ALERT = "det.alerts"
REJECT = "dlq.normalize"
ERROR = "dlq.detect"
TOPICS = {RAW: 3, NORM: 6, ALERT: 3, REJECT: 1, ERROR: 1}


def source(day):
    path, = Path("data/samples/apt29").glob(f"apt29_evals_day{day}_*.json")
    return path


def save(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, sort_keys=True, indent=2, allow_nan=False)+"\n")
    tmp.replace(path)


def load(path):
    return json.loads(path.read_text())


def file_hash(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def prepare(day, expected):
    ds, sha = DAYS[day]
    times, hosts, raw, norm = [], [], [0]*3, [0]*6
    reasons, target, refs = Counter(), {}, {}
    rejected, hashes = hashlib.sha256(), hashlib.sha256()
    for a, h in expected:
        target.setdefault(h, []).append(a)
    max_size = 0
    with source(day).open("rb") as f:
        for i, line in enumerate(f, 1):
            hashes.update(line)
            d = json.loads(line)
            times.append(event_time(d)[0])
            host = build_key(d)
            hosts.append(host)
            raw[crc32(host) % 3] += 1
            max_size = max(max_size, len(line))
            try:
                o = normalize(d, dataset_id=ds, ordinal=i)
            except UnmappedEvent as e:
                reasons[str(e)] += 1
                rejected.update(f"{i}\n".encode())
                continue
            norm[crc32(clave_particion(o)) % 6] += 1
            h = hashlib.sha1(json.dumps(o, ensure_ascii=False).encode()).hexdigest()
            if h in target:
                if h in refs:
                    raise ValueError(f"Huella ambigua {i}")
                refs[h] = i
    check("SHA-256", hashes.hexdigest(), sha)
    check("todas las alertas tienen origen", len(refs), len(target))
    check("totales", (len(times), sum(norm), len(expected)), (196081,194829,742) if day=="1" else (587286,585479,360))
    timeline = np.array(times, dtype=np.int64)
    np.save(ROOT/f"clock{day}.npy", timeline)
    np.save(ROOT/f"hosts{day}.npy", np.array(hosts, dtype="S"))
    dt = np.diff(timeline)
    ids = {aid: refs[h] for aid,h in expected}
    result = dict(day=day, dataset=ds, source=sha, first=int(timeline.min()), last=int(timeline.max()),
                  backwards=int((dt<0).sum()), worst_ms=int(-dt.min()), n=len(times), max_bytes=max_size,
                  raw=raw, norm=norm, rejected=sum(reasons.values()), reasons=reasons, alert_lines=ids,
                  rejected_lines=rejected.hexdigest(), alert_hash=digest(sorted(ids)),
                  clock=file_hash(ROOT/f"clock{day}.npy"), hosts=file_hash(ROOT/f"hosts{day}.npy"))
    save(ROOT/f"inputs{day}.json", result)
    print({k:v for k,v in result.items() if k not in ("alert_lines","reasons")}, flush=True)


def main():
    ROOT.mkdir(exist_ok=True, parents=True, mode=0o700)
    with connect() as client:
        expected = {day:client.query(f"""SELECT alert_id,event_hash FROM tfg.alerts_v2 FINAL
                     WHERE dataset_id='{ds}' ORDER BY alert_id""").result_rows for day,(ds,_) in DAYS.items()}
    for day in DAYS:
        prepare(day, expected[day])


if __name__ == "__main__":
    main()
