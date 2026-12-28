"""Lo que tiene que dar APT29 día 1 con las reglas de ahora, sacado del banco que lee los ficheros.

  python -m infra.k8s.v4_referencia BANCO

BANCO es la carpeta de `eval.v4.medir banco` y `correlacion`. Hay que repetirlo cada vez que cambien las reglas.
"""
import json
from pathlib import Path
import sys

import yaml

from infra.k8s.zenit.v4.comun import etapas, hecho, huella

APT29 = "SDWIN-200501225525"
SALIDA = Path("infra/k8s/zenit/v4/referencia.json")


def leer(ruta):
    with ruta.open(encoding="utf-8") as f:
        return [d for d in map(json.loads, f) if d["tfg"]["dataset_id"] == APT29]


def secuencias():
    """Las reglas que avisan cuando se completan varios pasos."""
    documentos = (d for f in Path("detection/rules/windows").glob("*.yml") for d in yaml.safe_load_all(f.read_text(encoding="utf-8")))
    return sorted(d["id"] for d in documentos if "correlation" in d)


def main(banco):
    resumen = json.loads((banco/"batch.json").read_text())
    alertas, senales, campanas = (leer(banco/f"{f}.jsonl") for f in ("alerts", "senales", "campaigns"))
    hechos, senal = ({a["alert_id"]: hecho(a, secuencias()) for a in lista} for lista in (alertas, senales))
    datos = dict(reglas=len(resumen["rules"]), secuencias=secuencias(), registros=resumen["leídos"][APT29], eventos=resumen["normalizados"][APT29],
                 alertas=len(alertas), senales=len(senales), campanas=len(campanas),
                 huella_alertas=huella(hechos.values()), huella_senales=huella(senal.values()),
                 huella_campanas=huella(etapas(d, hechos | senal) for d in campanas))
    SALIDA.write_text(json.dumps(datos, ensure_ascii=False, indent=1)+"\n", encoding="utf-8")
    print(json.dumps(datos, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
