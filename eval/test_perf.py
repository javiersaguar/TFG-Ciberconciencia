"""Pruebas de P10 sin Kafka, Docker, ClickHouse ni pesos de ML."""
from collections import defaultdict
from itertools import groupby
import csv
import gzip
import json

import numpy as np
import pytest

from eval.perf.archive import PUBLIC, ranks
from eval.perf.inputs import RAW, NORM, ALERT
from eval.perf.metrics import backlog, capacity, complies, emitter, latencies, sustained
from eval.perf.report import BUNDLE, outputs


def test_sustained_requires_three_increasing_minutes_and_no_empty_sample():
    s = list(range(1, 38))
    assert sustained(s) == 1
    assert sustained(s[:-1]) == 0
    assert sustained([0]+s) == 1
    s[22] = 0
    assert sustained(s) == 0
    s[22] = 2
    s[24] = s[12]
    assert sustained(s) == 0


@pytest.mark.parametrize("size", [3, 100, 196081, 587286])
def test_exact_order_statistics(size):
    values = np.random.default_rng(42).integers(0, 1000000001, size=size)
    actual = emitter(ranks(values), size)
    assert actual["emitter_max_ms"] == values.max()/1e6
    for p in (50, 95, 99):
        assert actual[f"emitter_p{p}_ms"] == pytest.approx(np.percentile(values, p)/1e6)


def test_tolerance_is_inclusive_and_all_limits_apply():
    row = dict(emitter_p99_ms=250, emitter_max_ms=1000, sustained_windows=0, final_lag=0)
    assert complies(row)
    for k in row:
        assert not complies({**row, k: row[k]+.000001})


def test_each_detector_only_counts_its_partition():
    water = {NORM: [10]*6, RAW: [1]*3, ALERT: [2]*3}
    positions = dict(norm=[0]*3, events=[10]*6, alerts=[1]*3, observe=[2]*3)
    for i in range(6):
        positions[f"detect{i}"] = [10-i if j == i else 0 for j in range(6)]
    result = backlog(dict(positions=positions, high=water))
    assert sum(result.values()) == 3+15+3
    assert result["detect", 3] == 3
    positions["detect3"][3] = 11
    with pytest.raises(ValueError):
        backlog(dict(positions=positions, high=water))


def test_only_later_readers_can_overtake_a_shared_snapshot():
    water = {NORM: [10]*6, RAW: [1]*3, ALERT: [2]*3}
    positions = dict(norm=[0]*3, events=[10]*6, alerts=[1]*3, observe=[2]*3)
    for i in range(6):
        positions[f"detect{i}"] = [0]*6
    positions["events"][2] = 12
    sample = dict(positions=positions, high=water, reason="tick")
    skew = defaultdict(list)
    assert backlog(sample, skew)["events", 2] == 0
    assert skew["events", 2] == [2]
    with pytest.raises(ValueError):
        backlog(dict(sample, reason="closed"), skew)
    positions["norm"][0] = 2
    with pytest.raises(ValueError):
        backlog(sample, skew)


def test_negative_latency_is_not_clipped():
    with pytest.raises(ValueError):
        latencies("test", (-1, 0, 10))


def test_capacity_uses_last_confirmation_not_last_read():
    jobs = {k: dict(first_ns=1, end_ns=10**9+1, count=6) for k in ("send", "norm", "events", "alerts", "detect_single")}
    for i in range(6):
        jobs[f"detect{i}"] = dict(first_ns=1+i, end_ns=10**9+1+i*10**9, count=1)
    src = dict(alert_hash="a", n=6, norm=[1]*6, alerts=6)
    patterns = dict(runs={str(i): dict(flink_ms=100, wall_ns=10**9) for i in range(6)})
    row = capacity(dict(jobs=jobs, patterns=patterns, single={"alert_hash": "a"}), src)
    assert row["six_per_s"] == 1 and row["patterns_wall_s"] == 6
    assert row["patterns_s"] == .6


def test_public_report_and_denominators():
    raw = (PUBLIC/BUNDLE).read_bytes()
    for path, data in outputs(raw).items():
        assert (PUBLIC/path).read_bytes() == data
    bundle = json.loads(gzip.decompress(raw))
    assert len(bundle["runs"]) == 9
    with (PUBLIC/"p10-subpasos.csv").open() as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 420
    assert sum(s["status"] == "confirmada" for s in rows) == 153
    assert sum(bool(s["published_ms"]) for s in rows) == 39
    assert sum(bool(s["aligned_ms"]) for s in rows) == 27
    assert not any(s["published_ms"] for s in rows if s["status"] != "confirmada")

def test_uncertain_snapshots_cannot_hide_a_three_minute_window():
    """Incluso considerando todas las lecturas adelantadas como pendientes, hay un cero inequívoco."""
    runs = json.loads(gzip.decompress((PUBLIC/BUNDLE).read_bytes()))["runs"]
    longest = 0
    for name, run in runs.items():
        if not name.startswith("live-"):
            continue
        possible = defaultdict(list)
        for sample in run["samples"]:
            if sample["stage"] != "live" or sample["reason"] != "tick":
                continue
            skew = defaultdict(list)
            for key, n in backlog(sample, skew).items():
                possible[key].append(n > 0 or key in skew)
        for sequence in possible.values():
            for value, group in groupby(sequence):
                if value:
                    longest = max(longest, len(list(group)))
    assert longest < 37


def test_public_tcp_and_figure():
    from eval.perf.figure import plot
    from eval.perf.http_tcp import compare
    from eval.perf.inputs import file_hash
    reference = json.loads(gzip.decompress((PUBLIC/BUNDLE).read_bytes()))
    assert plot(reference["runs"]) == (PUBLIC/"p10-colas.svg").read_bytes()
    tcp = json.loads((PUBLIC/"p10-tcp.json").read_text())
    assert tcp["reference"] == file_hash(PUBLIC/BUNDLE)
    assert tcp["summary"] == compare(tcp["measurements"], reference["http"])
