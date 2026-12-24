"""Gráfica SVG de la cola de detección. Cada punto suma las seis particiones del mismo instante."""
import argparse
import gzip
import json
import math

from eval.metrics import check
from eval.perf.archive import PUBLIC
from pathlib import Path
from eval.perf.report import BUNDLE

COLORS = ("#007572", "#d05b12", "#5441aa")


def plot(runs):
    series = {}
    for key, run in runs.items():
        if not key.startswith("live-"):
            continue
        origin = run["jobs"]["send"]["origin"]
        values = []
        for s in run["samples"]:
            if s["stage"] != "live" or s["reason"] != "tick":
                continue
            positions = s["positions"]
            pending = sum(max(0, high-positions[f"detect{i}"][i]) for i, high in enumerate(s["high"]["norm.events"]))
            values.append(((s["ns"]-origin)/60e9, pending))
        series[key] = values
    check("reproducciones", len(series), 6)
    max_y = max(5000, math.ceil(max(y for row in series.values() for _, y in row)/5000)*5000)
    max_x = math.ceil(max(x for row in series.values() for x, _ in row)/5)*5
    lines = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 980 606" role="img" aria-labelledby="title description">',
             '<title id="title">Registros pendientes de detección en APT29</title>',
             '<desc id="description">Dos días. Cada línea representa una repetición. Las seis colas terminan vacías.</desc>',
             '<rect width="980" height="606" fill="white"/>',
             '<g font-family="DejaVu Sans, sans-serif" font-size="14" fill="#263951">',
             '<text x="34" y="37" font-size="21" font-weight="bold">Registros pendientes de detección</text>']
    for i, color in enumerate(COLORS):
        x = 515+146*i
        lines.append(f'<path d="M{x} 31h24" stroke="{color}" stroke-width="3"/>')
        lines.append(f'<text x="{x+32}" y="36">Repetición {i+1}</text>')
    for d, base in [(1, 268), (2, 524)]:
        peak = max(y for k, row in series.items() if f"-d{d}-" in k for _, y in row)
        title = f"Día {d}   ·   Máximo observado de {peak:,} registros".replace(",", ".")
        lines.append(f'<text x="93" y="{base-189}" font-weight="bold">{title}</text>')
        for i in range(5):
            y = base-43*i
            label = f"{i*max_y/4:,.0f}".replace(",", ".")
            lines.append(f'<path d="M93 {y}h844" stroke="#dbe4ec"/>')
            lines.append(f'<text x="81" y="{y+5}" text-anchor="end">{label}</text>')
        for m in range(0, max_x+1, 5):
            x = 93+844*m/max_x
            lines.append(f'<text x="{x:.1f}" y="{base+23}" text-anchor="middle">{m}</text>')
        for i, color in enumerate(COLORS):
            points = " ".join(f"{93+844*x/max_x:.2f},{base-172*y/max_y:.2f}" for x, y in series[f"live-d{d}-r{i+1}"])
            lines.append(f'<polyline points="{points}" fill="none" stroke="{color}" stroke-width="1.8" opacity=".8"/>')
    lines.append('<text x="515" y="584" text-anchor="middle">Minutos desde el inicio de la reproducción · Muestras cada 5 s</text>')
    return ("\n".join([*lines, "</g></svg>", ""])).encode()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--output", type=Path, default=PUBLIC)
    args = parser.parse_args()
    path = args.output/"p10-colas.svg"
    image = plot(json.loads(gzip.decompress((args.output/BUNDLE).read_bytes()))["runs"])
    if args.check:
        check(path, image == path.read_bytes(), True)
    else:
        path.write_bytes(image)
