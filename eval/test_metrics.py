"""Casos pequeños de F7. No requieren tablas ni datos locales."""
import pytest

from eval.metrics import (DRAWS, PATTERNS, alert_changes, classify, cohort, comiset, index,
                          paired_difference, per_capture)


def campaign(uid, ds="a", pattern="P1", evidence=()):
    return dict(campaign_id=uid, dataset_id=ds, pattern_id=pattern, related_event_uids=list(evidence))


def test_review_overrides_expected_and_m_is_not_a_correct_pattern():
    rows = [campaign("1"), campaign("2", pattern="P2")]
    truth = {"a": {"P1"}}
    reviews = {"1": dict(dataset_id="a", pattern_id="P1", category="M"),
               "2": dict(dataset_id="a", pattern_id="P2", category="V")}
    labels = classify(rows, truth, reviews)
    result = cohort(truth, {}, rows, labels, {"1"})["total"]
    assert result["metrics"]["precision"]["value"] == .5
    assert result["metrics"]["precision_flipped"]["value"] == 1
    assert result["metrics"]["malicious_share"]["value"] == 1
    assert result["metrics"]["raw_recall"]["value"] == 1
    assert result["metrics"]["recall"]["value"] == 0


def test_reject_duplicate_and_unreviewed_campaign():
    with pytest.raises(ValueError, match="duplicado"):
        index([campaign("1"), campaign("1")], "campaign_id")
    with pytest.raises(ValueError, match="sin revisión"):
        classify([campaign("1")], {"a": set()}, {})


@pytest.mark.parametrize("uid,ds,pattern,label", [
    ("2", "a", "P1", "V"), ("1", "b", "P1", "R"), ("1", "a", "P2", "M"), ("1", "a", "P1", "?")])
def test_review_must_match(uid, ds, pattern, label):
    with pytest.raises(ValueError):
        classify([campaign("1")], {"a": {"P1"}},
                 {uid: dict(dataset_id=ds, pattern_id=pattern, category=label)})


def test_union_is_per_capture_and_counts_alerts_only():
    rows = [campaign("1", evidence=["x", "x", "event"]), campaign("2", pattern="P2", evidence=["x", "y"])]
    truth = {"a": {"P1", "P2"}, "b": {"P1"}, "empty": {"P2"}}
    data = cohort(truth, {"a": {"x", "y"}, "b": {"x", "event"}}, rows, classify(rows, truth, {}), set())
    assert data["total"]["counts"]["evidence"] == 2
    assert data["total"]["counts"]["ungrouped"] == 2
    assert data["total"]["metrics"]["reduction_global"]["value"] == 0
    assert data["total"]["metrics"]["recall"]["value"] == .5
    assert data["P1"]["counts"]["evidence"] == 1
    assert data["P3"]["metrics"]["precision"] == {"value": None, "ci95": None, "valid_draws": 0}


def test_paired_samples_preserve_empty_captures_and_ties():
    truth = {"a": {"P1"}, "b": {"P1"}}
    before = per_capture(truth, {"a": {"x"}}, [campaign("1", evidence=["x"])], {"1": "M"}, set(), PATTERNS)
    after = per_capture(truth, {"a": {"x"}}, [campaign("1", evidence=["x"])], {"1": "V"}, set(), PATTERNS)
    result = paired_difference(before, after)
    assert result["precision"]["value"] == 1
    assert 0 < result["precision"]["valid_draws"] < DRAWS
    assert result["recall"]["value"] == .5
    assert result["recall"]["valid_draws"] == DRAWS
    assert result == paired_difference(before, after)
    assert paired_difference(after, after)["recall"]["ci95"] is None


def test_rule_counts_and_out_of_sample_ids():
    alerts = [dict(dataset_id=d, alert_id=i, rule_id="r", rule_title="Rule")
              for d, i in [("a", "1"), ("a", "2"), ("b", "3")]]
    result = alert_changes({"a"}, {"a": {"1", "3"}}, alerts, [campaign("1", evidence=["2"])])
    assert result == {"retained": 1, "removed": 1,
                      "new_by_rule": {"r": {"title": "Rule", "added": 1, "evidence": 1}}}


def test_exposure_includes_silent_hosts_and_excludes_pilot():
    exposure = [dict(dataset_id=ds, device_hostname=h, ms=3_600_000)
                for ds, h in [("a", "one"), ("b", "one"), ("c", "two")]]
    alerts = [dict(dataset_id=ds, device_hostname="one", rule_level="high", rule_id="x")
              for ds in ["a", "pilot"]]
    result = comiset(exposure, alerts, [campaign("1", ds="pilot")], {"a", "b", "c"})
    assert result["groups"] == 2
    assert result["counts"] == {"hours": 3, "alerts": 1, "high": 1, "campaigns": 0}
    assert result["metrics"]["campaigns_per_hour"]["ci95"] is None
    with pytest.raises(ValueError, match="Fragmentos"):
        comiset(exposure[:-1], alerts, [], {"a", "b", "c"})
