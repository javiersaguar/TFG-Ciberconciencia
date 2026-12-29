"""Verificación local de calendarios con datos sintéticos, sin servicios ni red."""
from collections import namedtuple
import json

from eval.load.emit import emit
from .profiles import PROFILES, duration, schedule

Event = namedtuple("Event", "due_us dataset ordinal stamp_ms key body source")


def check():
    events = [Event(i * 10**6, "synthetic", i, i * 1000, b"host", str(i).encode(), "offline")
              for i in range(3600)]
    base = emit(events, 3600, 1)
    results = {}
    for profile in PROFILES:
        sent = emit(events, 3600, 1, schedule=schedule(profile))
        if (sent["logical_sha256"] != base["logical_sha256"] or sent["sends"] != len(events)
                or sent["timing_valid"] is not None
                or sent["duration_ns"] != sent["scheduled_ns"] or sent["duration_ns"] != duration(profile) * 10**9):
            raise ValueError(f"El calendario ha cambiado en {profile}")
        results[profile] = dict(stages=PROFILES[profile], seconds=duration(profile))
    return dict(mode="virtual", input="synthetic", records=len(events), logical_sha256=base["logical_sha256"],
                timing_valid=None, profiles=results)


if __name__ == "__main__":
    print(json.dumps(check(), sort_keys=True, indent=2))
