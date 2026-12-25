"""Control histórico opcional. Se ejecuta en lectura contra el corpus anterior, nunca sobre la reserva."""
import argparse
from datetime import timezone
import json

from eval.metrics import check
from eval.reserve.adapter import OUT, content, emit
from eval.substeps import connect


def audit_history():
    with connect() as db:
        datasets, first, last = db.query("""
            SELECT uniqExact(dataset_id), min(time), max(time) FROM tfg.events FINAL""").result_rows[0]
        count, mentions = db.query("""
            SELECT count(), countIf(match(lower(dataset_id), 'apt[-_ ]?3([^0-9]|$)|empire_apt3|caldera_attack'))
            FROM tfg.verdad_datasets FINAL""").result_rows[0]
    check("fichas APT3", mentions, 0)
    check("corpus no vacío", datasets > 0 and count > 0, True)
    def utc(t):
        return t.replace(tzinfo=timezone.utc).isoformat(timespec="milliseconds")
    dates = json.loads((OUT/"referencia.json").read_text())
    for case in ("caldera", "empire"):
        check("separación temporal", dates[case]["last"] < utc(first), True)
    return dict(first=utc(first), last=utc(last), datasets=datasets, cards=count, mentions=mentions)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    output = audit_history()
    print(output)
    emit(OUT/"historico.json", content(output), args.check)
