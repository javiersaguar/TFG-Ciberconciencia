"""Regresiones P5/P9 sobre ejemplos pequeños y el corte publicado, sin ClickHouse."""
import csv
import hashlib
import json
from itertools import combinations
from math import nextafter

import numpy as np
import pytest

from eval import p5, p9
from eval.run_evaluation import digest
from eval.substeps import OUT


def test_folds_exclude_whole_host_and_lab():
    rows = [dict(group="cal", host=h, clean=ok) for h in ["A", "B", "C"] for ok in (True, False)]
    rows.append(dict(group="lab", host="VM", clean=True))
    for filtered in (False, True):
        folds = list(p5.folds(rows, filtered))
        assert [h for h, _, _ in folds] == ["A", "B", "C", "external"]
        for host, train, test in folds:
            assert all(rows[i]["group"] == "cal" and rows[i]["host"] != host for i in train)
            assert all(rows[i]["clean"] or not filtered for i in train)
            assert len(train) == (3 if host == "external" else 2) * (1 if filtered else 2)
        assert sorted(i for _, _, test in folds for i in test) == list(range(len(rows)))


def test_manifest_crossing_midnight():
    row = dict(Tecnica="ejemplo", InicioUtc="2026-07-30 23:59:59.999", FinUtc="2026-07-31 00:00:00.001")
    a, b = p5.manifest_labels([row])
    assert b == a+1
    with pytest.raises(ValueError):
        p5.manifest_labels([dict(row, FinUtc="2026-07-30 00:00:00")])


def test_threshold_does_not_double_count_or_split_ties():
    score = np.array([.9, .8, .8, .7, .6])
    sigma = np.array([True, False, False, False, False])
    assert p5.threshold(sigma, score, 0) is None
    assert p5.threshold(sigma, score, 5) == 0
    for budget, count in [(1, 1), (2, 1), (3, 3), (4, 4)]:
        cutoff = p5.threshold(sigma, score, budget)
        assert (sigma | (score >= cutoff)).sum() == count
        assert (sigma | (score >= nextafter(cutoff, 0))).sum() > budget


def test_six_of_ten_and_missing_scores():
    x = np.array([[.4]*5+[.5]*5, [.4]*4+[.5]*6])
    assert list(p5.majority(x) >= .5) == [False, True]
    with pytest.raises(ValueError):
        p5.majority(x[:, :9])
    x[1, 1] = np.nan
    with pytest.raises(ValueError):
        p5.majority(x)


def test_unknown_is_separate_from_reference():
    rows = [dict(name="known", label="test", group="lab"), dict(name="?", label="unknown", group="day1"),
            dict(name="clean", label="reference", group="base"), dict(name="residue", label="residue", group="base")]
    result = p5.measure(rows, np.ones(4, dtype=bool), np.zeros(4, dtype=bool), p5.masks(rows))
    assert result["precision"] == .5 and result["unknown1"] == 1
    assert result["gained"] == "known" and result["base_added"] == "clean"
    assert result["within_test_cost"] == 0


def test_expectation_equals_enumeration():
    rows = [dict(severity=4, steps={"a"}, alerts=3), dict(severity=3, steps={"a", "b"}, alerts=4),
            dict(severity=3, steps={"b", "c"}, alerts=2), dict(severity=3, steps=set(), alerts=7),
            dict(severity=3, steps={"d"}, alerts=1), dict(severity=2, steps={"z"}, alerts=12)]
    for k in (2, 3, 4, 5):
        scenarios = [[rows[0], *sample] for sample in combinations(rows[1:5], k-1)]
        got = p9.top_k(rows, "severity", k)
        assert got["steps"] == pytest.approx(np.mean([len(set.union(*(r["steps"] for r in s))) for s in scenarios]))
        assert got["alerts"] == pytest.approx(np.mean([sum(r["alerts"] for r in s) for s in scenarios]))
        assert got["unlinked"] == pytest.approx(np.mean([sum(not r["steps"] for r in s) for s in scenarios]))
        assert got["probability"]["a"] == 1 and "z" not in got["probability"]
        assert p9.top_k(rows[::-1], "severity", k) == got
    with pytest.raises(ValueError):
        p9.top_k(rows, "severity", len(rows)+1)


def test_alert_links_unique_and_direct_only_excluded():
    r = dict(row_id="r", variety=2, severity=1, ids=["x"], alerts=1)
    step = dict(step="s", confirmed="1", alert="1")
    proof = dict(s=[dict(alerts=[dict(id="x", position=1)])])
    assert p9.attach([r], [step, dict(step, step="other", alert="0")], proof) == (1, 1)
    assert r["steps"] == {"s"}
    with pytest.raises(ValueError, match="dos filas"):
        p9.attach([r, dict(r, row_id="other")], [step], proof)
    with pytest.raises(ValueError, match="Posición"):
        p9.attach([dict(r, ids=["y"])], [step], proof)


def test_saved_votes_reconstruct_all_unions():
    with (OUT/"p5-votos.csv").open() as stream:
        scores = list(csv.DictReader(stream))
    with (OUT/"p5-cortes.csv").open() as stream:
        cuts = list(csv.DictReader(stream))
    assert len(scores) == 581*4
    for row in cuts:
        if not row["threshold"]:
            continue
        key = f"votes_{row['budget']}_{row['sigma']}"
        selected = []
        for v in scores:
            if (v["model"], v["fit"]) != (row["model"], row["fit"]):
                continue
            votes = "".join(str(int(float(v[f"seed{i}"]) >= float(row["threshold"]))) for i in range(10))
            assert v[key] == votes
            if int(v["sigma"]) > p5.LEVELS.index(row["sigma"]) or votes.count("1") >= 6:
                selected.append(v)
        assert sum(v["label"] == "calibration" for v in selected) == int(row["cal"]) <= int(row["cap"])
        assert sum(v["label"] == "reference" for v in selected) == int(row["base"])
        assert sum(v["label"] in ("test", "blocked") for v in selected) == int(row["lab"])
        for day in ("day1", "day2"):
            assert sum(v["group"] == day and v["label"] == "confirmed" for v in selected) == int(row[day])


def test_report_integrity():
    report = json.loads((OUT/"presupuestos.json").read_text())
    fingerprint = report.pop("fingerprint")
    assert digest(report) == fingerprint
    for name, h in report["outputs"].items():
        assert hashlib.sha256((OUT/name).read_bytes()).hexdigest() == h
    assert report["p5"]["interval_check"]["T1055"]["inside"] == 0
    for d, data in report["p9"].items():
        assert data["rows"] == {"1": 67, "2": 74}[d]
        for point in data["points"]:
            assert sum(point["probability"].values()) == pytest.approx(point["steps"])
            assert 0 <= point["steps"] <= data["steps"]
            assert 0 <= point["unlinked"] <= point["k"]
