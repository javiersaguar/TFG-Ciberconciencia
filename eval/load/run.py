"""E5.2b. Por defecto valida el calendario sin esperar ni abrir conexiones."""
import argparse
import os
from fractions import Fraction
from pathlib import Path

from .common import HOURS, ROOT, read, require, revision, save, sha
from .emit import Broker, emit, prefetch
from .timeline import plan


def run(args):
    directory = ROOT / args.prepared
    manifest = directory / "manifest.json"
    require(args.speed > 0 and args.speed <= 4, "Velocidad en el intervalo (0, 4]")
    report = dict(code=revision("run.py", "emit.py", "timeline.py", "prepare.py"),
                  manifest_sha256=sha(manifest), mode=args.mode, hour=args.hour, seed=args.seed,
                  speed=str(args.speed), start=args.start, seconds=args.seconds, topic=args.topic,
                  transport="redpanda" if args.broker else "virtual")
    events, groups, expected = plan(directory, read(manifest), args.mode, args.hour, args.hosts,
                                    args.seed, args.start, args.seconds)
    report.update(groups=groups, expected=expected)
    broker = Broker(args.broker, args.topic) if args.broker else None
    with prefetch(events) as stream:
        result = emit(stream, args.seconds, args.speed, broker)
    report.update(result)
    if broker:
        report["readback"] = broker.verify_log()
    require(result["counts"] == {k: v for k, v in expected.items() if v}, "Recuento distinto de la planificación")
    report["status"] = "invalid_timing" if result["timing_valid"] is False else "verified"
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("prepared", help="Nombre de la preparación en el disco externo")
    parser.add_argument("output", type=Path, help="Fichero nuevo para el informe agregado")
    parser.add_argument("--mode", choices=["control", "background", "mixed"], default="mixed")
    parser.add_argument("--hour", type=int, choices=HOURS, default=6)
    parser.add_argument("--start", type=int, default=0, help="Segundo inicial de la hora")
    parser.add_argument("--seconds", type=int, default=3600)
    parser.add_argument("--hosts", type=int, choices=range(1, 51), default=13)
    parser.add_argument("--seed", type=int, default=5202)
    parser.add_argument("--speed", type=Fraction, default=Fraction(1))
    parser.add_argument("--broker", help="Broker desechable local de E5.2")
    parser.add_argument("--topic", default="raw.e52.pilot")
    args = parser.parse_args()
    require(args.prepared.isascii() and args.prepared.replace("-", "").isalnum(), "Nombre de preparación")
    os.umask(0o077)
    args.output.parent.mkdir(exist_ok=True, parents=True)
    args.output.touch(exist_ok=False)
    try:
        report = run(args)
    except Exception as exc:
        save(args.output, {"status": "failed", "error": type(exc).__name__})
        raise
    save(args.output, report)
    print(report["status"], report["transport"], report["sends"], report["logical_sha256"])
    if report["status"] != "verified":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
