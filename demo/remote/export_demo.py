"""Exporta solo la vista pública de C01 para el modo local del portal."""
import json
from server import ROOT, Session, catalog

if __name__ == "__main__":
    session = Session(catalog())
    session.load("C01")
    session.act("play", None, 0)
    session.tick(3600)
    snapshot = session.snapshot(False)
    snapshot.update(run="LOCAL", revision=0)
    destination = ROOT / "frontend/src/api/demo-local.json"
    destination.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(destination)
