"""Orquestación secuencial de E5.2d. Se reanuda únicamente desde informes verificados."""
import fcntl
import json
import re
import subprocess
import sys
import time
from pathlib import Path

from infra.k8s.zenit.load.profiles import BASE, EXTRA

ROOT = Path("data/e52c")
APT = "SDWIN-200501225525"
BACKGROUND = "COMISET-20220706-06-R00"


def check(report, previous, scenario, transport):
    if report["scenario"] != scenario or bool(report.get("transport")) != transport:
        raise ValueError("Escenario o circuito distinto")
    if previous and report["calendar"]["manifest_sha256"] != previous[0]["calendar"]["manifest_sha256"]:
        raise ValueError("Cambio de manifiesto durante el ensayo")
    if report["emit"]["sends"] != report["readback"]["records"]:
        raise ValueError("Fallo de relectura")
    if transport:
        return
    if report["queues"]["final_lag"] != 0:
        raise ValueError("Cola final pendiente")
    if scenario in ("adjust", "background"):
        return
    if not report["d1"]:
        raise ValueError("Falta la proyección D1")
    for prior in previous:
        if prior.get("transport") or prior["scenario"] == "adjust":
            continue
        if prior["d1"] and (report["d1"] != prior["d1"] or report["sources"][APT] != prior["sources"][APT]):
            raise ValueError("La mezcla altera las evidencias del control")
        if scenario != "h7" and BACKGROUND in prior["sources"] and BACKGROUND in report["sources"]:
            if report["sources"][BACKGROUND] != prior["sources"][BACKGROUND]:
                raise ValueError("La mezcla altera el fondo de la hora 06")


def command(*args):
    subprocess.run(["bash", "infra/k8s/load.sh", *args], check=True)


def save(path, doc):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False, sort_keys=True, indent=2) + "\n")
    tmp.replace(path)


def matrix(tag):
    if not re.fullmatch("[a-z][a-z0-9]{0,11}", tag):
        raise ValueError("Usa de 1 a 12 letras minúsculas o dígitos, empezando por letra")
    from infra.k8s.analysis_load import export
    state = {"tag": tag, "complete": False, "runs": [], "discarded": []}
    index = ROOT / f"{tag}-series.json"
    previous = []
    pilot = None
    for i, scenario in enumerate((*BASE, *EXTRA)):
        transport = scenario in EXTRA and any(r.get("saturation") for r in previous)
        mode = "transport" if transport else "run"
        suffix = scenario + (str(i-2) if scenario == "h6" else "")
        for attempt in range(2):
            run_id = f"{tag}-{suffix}" + ("-retry" if attempt else "")
            path = ROOT / run_id
            if (path / "retired").exists() and (path / "incomplete.log").exists():
                state.setdefault("incomplete", {})[run_id] = (path / "retired").read_text().strip()
                run_id += "-fresh"
                path = ROOT / run_id
            print(time.strftime("%FT%T%z"), run_id, mode, flush=True)
            if not (path / "report.json").is_file():
                if path.exists():
                    raise ValueError(f"Intento incompleto en {path}. Conservarlo y revisar el fallo antes de repetir.")
                command(mode, scenario, run_id, pilot or run_id)
            report = json.loads((path / "report.json").read_text())
            check(report, previous, scenario, transport)
            if not (path / "parked").exists():
                command("park", run_id)
            if report["status"] == "verified" and report["emit"]["timing_valid"]:
                break
            if report["status"] != "invalid-timing":
                raise ValueError(f"Estado inesperado de {run_id}")
            state["discarded"].append(run_id)
            save(index, state)
            export(tag)
            # Una sobrecarga deliberada del emisor ya mide el límite de ese perfil.
            if transport:
                break
        else:
            raise ValueError(f"Dos emisiones inválidas en {scenario}")
        if scenario == "adjust":
            pilot = run_id
        if run_id not in state["discarded"]:
            previous.append(report)
            state["runs"].append(run_id)
        save(index, state)
        export(tag)
    state["complete"] = True
    save(index, state)
    export(tag)


if __name__ == "__main__":
    with (ROOT / "series.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        matrix(sys.argv[1])
