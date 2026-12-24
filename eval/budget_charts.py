"""Figuras estáticas para el informe del paso 4 de F7."""
from io import BytesIO

import numpy as np
from matplotlib.figure import Figure
from matplotlib.patches import Patch

from eval.p5 import BUDGETS
from eval.p9 import LIMITS, ORDERS

INK, SECONDARY, ACCENT, GREEN = "#16233b", "#52647c", "#3457eb", "#057f71"


def canvas(section, heading, subtitle):
    fig = Figure(figsize=(11, 4.7), dpi=150, facecolor="white")
    fig.text(.045, .92, "ZENIT   /   F7     •     "+section, size=10, weight="bold", color=ACCENT)
    fig.text(.045, .82, heading, size=19, weight="bold", color=INK)
    fig.text(.045, .75, subtitle, size=11, color=SECONDARY)
    return fig


def decorate(ax, axis):
    ax.set_axisbelow(True)
    ax.grid(axis=axis, color="#e1e7f1", linewidth=.7)
    ax.tick_params(length=0, colors=SECONDARY, labelsize=10, pad=7)
    for spine in ax.spines.values():
        spine.set_visible(False)


def png(fig):
    buf = BytesIO()
    fig.savefig(buf, format="png", metadata={"Software": "Zenit"})
    return buf.getvalue()


def lab_chart(cuts, totals):
    fig = canvas("P5", "Carga de revisión en el laboratorio",
                 f"Ventanas marcadas entre las {totals['base']} de referencia, manteniendo el nivel de Sigma del presupuesto.")
    options = [("off", "Solo Sigma", SECONDARY), ("ml1", "Sigma + ML-1", ACCENT),
               ("volume", "Sigma + volumen", GREEN)]
    for i, level in enumerate(BUDGETS):
        ax = fig.add_axes([.19+i*.475, .17, .29, .45])
        ax.set_title(("Nivel medio o superior", "Nivel alto o superior")[i], color=INK, fontsize=11, weight="bold", pad=12)
        decorate(ax, "x")
        values = {r["model"]: r["base"] for r in cuts
                  if r["budget"] == r["sigma"] == level and r["fit"] != "filtered"}
        for j, (key, _, color) in enumerate(options):
            ax.barh(2-j, values[key], color=color, height=.5)
            ax.text(values[key]+1.5, 2-j, str(values[key]), va="center", color=INK, weight="bold", fontsize=11)
        ax.set_yticks([2, 1, 0], [name for _, name, _ in options])
        ax.set_xlim(0, totals["base"]+2)
        ax.set_xticks([0, 20, 40, totals["base"]])
    fig.text(.045, .035, "Cada ventana dura cinco minutos. La muestra de referencia procede de una sola máquina.",
             color=SECONDARY, size=10)
    return png(fig)


def priority_chart(days):
    fig = canvas("P9", "Hitos de APT29 visibles según el orden de revisión",
                 "Subpasos distintos con alerta vinculada al evento. Cada grupo indica cuántas filas se revisan.")
    colors = [ACCENT, GREEN]
    for i, d in enumerate(("1", "2")):
        ax = fig.add_axes([.065+.483*i, .17, .405, .43])
        ax.set_title(f"Día {d}  ·  {days[d]['steps']} hitos con alerta", color=INK, fontsize=11, weight="bold", pad=9)
        decorate(ax, "y")
        x = np.arange(len(LIMITS))
        for j, order in enumerate(ORDERS):
            values = {r["k"]: r["steps"] for r in days[d]["points"] if r["order"] == order}
            bars = ax.bar(x+(j-.5)*.37, [values[k] for k in LIMITS], .34, color=colors[j])
            labels = [f"{values[k]:.2f}".rstrip("0").rstrip(".").replace(".", ",") for k in LIMITS]
            ax.bar_label(bars, labels=labels, fontsize=9, padding=3, weight="bold", color=INK)
        ax.set_xticks(x, [f"{k} filas" for k in LIMITS])
        ax.set_yticks([0, 2, 4, 6])
        ax.set_ylim(0, 7.7)
    fig.legend(handles=[Patch(color=c, label=n) for c, n in zip(colors, ("Variedad", "Severidad"))],
               frameon=False, loc="lower left", bbox_to_anchor=(.035, .006), ncol=2, labelcolor=INK, fontsize=10)
    fig.text(.39, .037, "Las fracciones reflejan el valor esperado al resolver los empates.", color=SECONDARY, size=10)
    return png(fig)
