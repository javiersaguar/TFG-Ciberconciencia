"""Paso 4 de F7. Recalcular P5 y P9 con ClickHouse en modo de lectura."""
import argparse
import csv
import hashlib
import io
import json
import platform
from importlib.metadata import version

from eval import p5, p9
from eval.metrics import DRAWS, SEED, check
from eval.run_evaluation import Sources, digest
from eval.substeps import OUT, connect

PINNED = {
    "docs/evaluation-protocol.md": "4dbbdf07ae05915b682f32644296e580c997bff1570bb119ea83e7e68c1c41bf",
    "eval/resultados/subpasos.csv": "33b16fb2cb4f99ff5bad3274e5ad0e039b2f5bb6df0fa841f0500364009ec70e",
    "eval/resultados/subpasos.json": "59e9abde44f8bcd0410bdb586acb7bef301de8ff6f9c7ea849d8f601afb5be40",
}
CODE = ("docs/f7-presupuestos-metodo.md", "eval/budgets.py", "eval/p5.py", "eval/p9.py", "eval/budget_charts.py",
        "eval/metrics.py", "eval/run_evaluation.py", "eval/apt29_reference.py", "eval/substeps.py",
        "ml/anomaly/features.py", "ml/anomaly/train.py", "scoring/cargar_alertas.py",
        "scoring/ataque_normal.py", "scoring/filas_windows.py")


def csv_bytes(rows):
    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=rows[0], lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return stream.getvalue().encode()


def calculate(workers):
    sources = Sources()
    for path, expected in PINNED.items():
        sources.read(path)
        check(path, sources.hashes[path], expected)
    for path in CODE:
        sources.read(path)
    with connect() as client:
        rows, columns = p5.read_windows(sources, client)
        audit = p5.label_audit(sources, client)
        days, table = p9.evaluate(sources, client)
    scores, sizes = p5.fit(rows, columns, workers)
    summary, cuts, votes = p5.compare(rows, scores)
    from eval.budget_charts import lab_chart, priority_chart
    files = {"p5-cortes.csv": csv_bytes(cuts), "p5-votos.csv": csv_bytes(votes),
             "p9-filas.csv": csv_bytes(table), "p5-carga.png": lab_chart(cuts, summary["totals"]),
             "p9-hitos.png": priority_chart(days)}
    report = dict(base_commit="a078ad743aae0a3f17d9eb458dbd9e403d6bc2fb", sha256=sources.hashes,
                  packages={k: version(k) for k in ("numpy", "pandas", "scipy", "scikit-learn",
                                                    "clickhouse-connect", "matplotlib")},
                  python=platform.python_version(), bootstrap=dict(seed=SEED, draws=DRAWS),
                  p5=dict(**summary, interval_check=audit, features=columns, training=sizes, seeds=p5.SEEDS,
                          n_estimators=200, vote_min=6, minutes=5, contamination=0.05, classes=[1007, 1001, 4001]),
                  p9=days, outputs={k: hashlib.sha256(v).hexdigest() for k, v in files.items()})
    report["fingerprint"] = digest(report)
    files["presupuestos.json"] = (json.dumps(report, sort_keys=True, indent=2, ensure_ascii=False,
                                              allow_nan=False)+"\n").encode()
    return files, report["fingerprint"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Reentrenar y contrastar sin escribir")
    parser.add_argument("--workers", type=int, default=4, help="Ajustes simultáneos de Isolation Forest")
    args = parser.parse_args()
    if args.workers < 1:
        parser.error("--workers debe ser positivo")
    files, fingerprint = calculate(args.workers)
    for filename, data in files.items():
        path = OUT / filename
        if args.check:
            check(filename, path.read_bytes() == data, True)
        else:
            tmp = path.with_suffix(path.suffix+".tmp")
            tmp.write_bytes(data)
            tmp.replace(path)
    print("Verificado" if args.check else "Guardado", "P5 y P9", fingerprint)


if __name__ == "__main__":
    main()
