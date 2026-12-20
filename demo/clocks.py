"""Audita ambos relojes sobre la entrada original, sin alterar los eventos."""
from collections import Counter
import json
from pathlib import Path
import sys

from pipeline.normalize.ocsf_common import event_time
from pipeline.replay_dataset import extract_timestamp


def audit(lines):
    sources = Counter()
    backward = changed = maximum = count = missing = 0
    previous = None
    for line in lines:
        event = json.loads(line)
        count += 1
        timestamp, source = event_time(event)
        sources[source] += 1
        if timestamp is None:
            missing += 1
            continue
        changed += timestamp != extract_timestamp(event)
        if previous is not None and timestamp < previous:
            backward += 1
            maximum = max(maximum, previous - timestamp)
        previous = timestamp
    return dict(records=count, sources=dict(sources), backward=backward,
                max_backward_ms=maximum, different_from_replay=changed, missing=missing)


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    with (directory / "day1.jsonl").open("rb") as stream:
        result = audit(stream)
    (directory / "clock.json").write_text(json.dumps(result, indent=2))
    print(result)
