"""Junta lo que deja una corrida de la v4 en un informe con las mismas medidas que E5.2d.

  python3 infra/k8s/v4_informe.py CARPETA             el informe, en JSON
  python3 infra/k8s/v4_informe.py --tabla CARPETA…    una fila por corrida, en Markdown
"""
import json
from pathlib import Path
import sys

ENTRADA = "raw.host.windows"


def sostenidas(cola):
    """Ventanas de tres minutos en las que la cola no deja de crecer. Es el criterio de E5.2d."""
    return sum(cola[i] < cola[i+12] < cola[i+24] < cola[i+36] and min(cola[i:i+37]) > 0 for i in range(len(cola)-36))


def recursos(carpeta):
    filas = [list(map(float, linea.split())) for linea in (carpeta/"nodo.tsv").read_text().splitlines()]
    nucleos = [(b[1]-a[1])/1e6/(b[0]-a[0]) for a, b in zip(filas, filas[1:]) if b[0] > a[0]]
    return dict(nucleos_media=round((filas[-1][1]-filas[0][1])/1e6/(filas[-1][0]-filas[0][0]), 2), nucleos_pico=round(max(nucleos), 2),
                memoria_gib=round(max(f[2] for f in filas)/2**30, 2), memoria_anonima_gib=round(max(f[3] for f in filas)/2**30, 2))


def informe(carpeta):
    datos = json.loads((carpeta/"comprobar.json").read_text())
    envio = datos["envio"]
    muestras = [json.loads(linea) for linea in (carpeta/"colas.jsonl").read_text().splitlines()]
    durante = [m["colas"] for m in muestras if m["enviando"]]
    drenaje = max(0, datos["guardado_ms"]-datos["enviado_ms"])/1000
    enviando = envio["duration_ns"]/1e9
    grupos = dict(servicio=ENTRADA, eventos="norm.events.v4", alertas="det.alerts.v4", senales="det.signals.v4")
    version, *cambios = (carpeta/"version").read_text().splitlines()
    return dict(
        id=carpeta.name, perfil=datos["perfil"], version=version, con_cambios=bool(cambios),
        valida=envio["timing_valid"], registros=envio["sends"], previstos_s=round(envio["sends"]*1e9/envio["scheduled_ns"], 1),
        enviados_s=round(envio["sends"]/enviando, 1), procesados_s=round(envio["sends"]/(enviando+drenaje), 1), drenaje_s=round(drenaje, 1),
        retraso_de_envio_ms=envio["send_delay"],
        cola_mayor={g: max(sum(n for sitio, n in m["colas"].items() if sitio.startswith(t+"/")) for m in muestras) for g, t in grupos.items()},
        saturadas=sorted(sitio for sitio in durante[0] if sostenidas([m[sitio] for m in durante])) if durante else [],
        flink_ms={p: int(ms) for p, ms in map(str.split, (carpeta/"flink.ms").read_text().splitlines())} if (carpeta/"flink.ms").exists() else {},
        nodo=recursos(carpeta), calendario=envio["logical_sha256"], datos=datos["datos"], apt29=datos["apt29"])


def numero(n, decimales=0):
    return f"{n:,.{decimales}f}".translate(str.maketrans(",.", ".,"))


def fila(d):
    esperas = " · ".join(f"{numero(v['alerts_v4']['p50']/1000, 1)} / {numero(v['alerts_v4']['p99']/1000, 1)} s" for v in d["datos"].values() if v["alerts_v4"])
    return (f"| {d['id']} | {d['perfil']} | {numero(d['registros'])} | {numero(d['previstos_s'])} | {numero(d['procesados_s'])} | "
            f"{numero(d['cola_mayor']['servicio'])} | {numero(d['drenaje_s'], 1)} | {esperas or '—'} | {numero(d['nodo']['nucleos_media'], 1)} | "
            f"{'igual' if d['apt29'] else '—'} | {'sí' if d['valida'] else 'no'} |")


if __name__ == "__main__":
    if sys.argv[1] == "--tabla":
        print("| Corrida | Perfil | Registros | Le llegan/s | Procesa/s | Cola mayor | Drenaje (s) | Espera de las alertas (p50 / p99) | Núcleos | APT29 | Envío válido |")
        print("|---|---|---:|---:|---:|---:|---:|---|---:|---|---|")
        for ruta in sys.argv[2:]:
            print(fila(json.loads((Path(ruta)/"informe.json").read_text())))
    else:
        print(json.dumps(informe(Path(sys.argv[1])), ensure_ascii=False, indent=1))
