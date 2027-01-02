"""Lee los flujos de Orion 2026 y compara el tráfico normal con el ataque, en ventanas de diez segundos.

    python -m eval.dos.orion          días 2 y 3, los de ajuste. Deja el perfil en eval/resultados/dos/perfil-orion.json

Los días 1, 4 y 5 son de evaluación y este programa no los abre. Lee el ZIP del disco externo sin extraerlo y guarda en data/orion las
columnas útiles. Protocolo y límites en docs/e4-dos.md.
"""
import compression.zstd
import json
from pathlib import Path
import zipfile

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.csv as lector
import pyarrow.parquet as parquet

ZIP = Path("data/external/orion-2026/dataset_orion_2026_csv.zip")
COPIA, PERFIL = Path("data/orion"), Path("eval/resultados/dos/perfil-orion.json")
AJUSTE = "day2", "day3"
VENTANA = 10
PROTOCOLOS = {1: "ICMP", 6: "TCP", 17: "UDP"}
# Los días 1 y 2 llaman de otra forma a las mismas columnas.
COLUMNAS = {"timestamp": None, "src_ip": None, "dst_ip": None, "dst_port": None, "protocol": None, "str_label": None, "flw_duration": "flow_duration",
            "fwd_pkt_total": "total_fwd_packets", "bwd_pkt_total": "total_bwd_packets", "fwd_pkt_len_total": "total_length_of_fwd_packet"}
TEXTO = {"timestamp", "src_ip", "dst_ip", "str_label"}


def preparar(dia):
    if dia not in AJUSTE:
        raise ValueError(f"{dia} es de evaluación")
    destino = COPIA/f"flujos-{dia}.parquet"
    if destino.exists():
        return destino
    COPIA.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(ZIP) as z:
        miembro = f"dataset_orion_2026_csv/{dia}.csv.zst"
        with compression.zstd.open(z.open(miembro), "rt") as f:
            cabecera = f.readline().strip().split(",")
        nombres = [c if c in cabecera else viejo for c, viejo in COLUMNAS.items()]
        tipos = {n: pa.string() if c in TEXTO else pa.float64() for n, c in zip(nombres, COLUMNAS)}
        provisional = destino.with_suffix(".parcial")
        with compression.zstd.open(z.open(miembro)) as f:
            tabla = lector.open_csv(f, read_options=lector.ReadOptions(block_size=1 << 25),
                                    convert_options=lector.ConvertOptions(include_columns=nombres, column_types=tipos))
            with parquet.ParquetWriter(provisional, pa.schema([(c, tipos[n]) for c, n in zip(COLUMNAS, nombres)])) as salida:
                for lote in tabla:
                    salida.write_batch(lote.rename_columns(list(COLUMNAS)))
    provisional.rename(destino)
    return destino


def leer(dia):
    f = pd.read_parquet(preparar(dia))
    hora = pd.to_datetime(f.timestamp, format="ISO8601")
    f["t"] = (hora-hora.min().normalize()).dt.total_seconds()
    f["dura"] = f.flw_duration/1e6   # Viene en microsegundos: cuadra con los paquetes por segundo de cada fila
    return f


def ventanas(f):
    """Flujos nuevos y paquetes por segundo que recibe cada destino, por protocolo. Un flujo cuenta como nuevo en la ventana en que empieza. Sus
    paquetes se reparten por igual mientras dura, porque el CSV no dice cuándo llegó cada uno.

    También cuentan los paquetes de vuelta, para quien abrió el flujo: el capturador corta los flujos a los 120 segundos, y al seguir con
    otro a veces cambia el origen por el destino."""
    fin = f.t+f.dura
    primera, ultima = (f.t//VENTANA).astype(int).to_numpy(), (fin//VENTANA).astype(int).to_numpy()
    cuantas = ultima-primera+1
    i = np.repeat(np.arange(len(f)), cuantas)
    w = primera[i]+np.arange(len(i))-np.repeat(np.cumsum(cuantas)-cuantas, cuantas)
    dentro = np.minimum((w+1)*VENTANA, fin.to_numpy()[i])-np.maximum(w*VENTANA, f.t.to_numpy()[i])
    dura = f.dura.to_numpy()[i]
    parte = np.divide(dentro, dura, out=np.ones(len(i)), where=dura > 0)
    comun = {"protocolo": f.protocol.to_numpy()[i].astype(int), "w": w, "ataque": f.str_label.to_numpy()[i]}
    g = pd.concat([pd.DataFrame({"destino": f[equipo].to_numpy()[i], **comun, "paquetes": f[paquetes].to_numpy()[i]*parte/VENTANA, "flujos": flujos})
                   for equipo, paquetes, flujos in (("dst_ip", "fwd_pkt_total", (w == primera[i])/VENTANA), ("src_ip", "bwd_pkt_total", 0.))])
    g = g[(g.paquetes > 0) | (g.flujos > 0)]
    etiqueta = g[g.ataque != "Benign"].groupby(["destino", "protocolo", "w"]).ataque.first()
    g = g.groupby(["destino", "protocolo", "w"])[["paquetes", "flujos"]].sum().join(etiqueta).reset_index()
    return g.fillna({"ataque": "Benign"})


def resumen(x):
    return {"ventanas": len(x), **{c: {"mediana": round(x[c].median(), 1), "p99": round(x[c].quantile(.99), 1), "máximo": round(x[c].max(), 1)}
                                   for c in ("flujos", "paquetes")}}


def main():
    sale = {}
    for dia in AJUSTE:
        g = ventanas(leer(dia))
        normal = g[g.ataque == "Benign"]
        principales = normal.groupby(["destino", "protocolo"]).paquetes.sum().nlargest(3).index
        sale[dia] = {
            "normal": {f"{d} {PROTOCOLOS[p]}": resumen(normal[(normal.destino == d) & (normal.protocolo == p)]) for d, p in principales},
            "ventanas normales con ICMP": int((normal.protocolo == 1).sum()),
            # El primer y el último trozo de un ataque no llenan la ventana, y las respuestas de la víctima llevan también su etiqueta.
            "ataque": {a: resumen(x[x.destino.isin([d for d, _ in principales])]) for a, x in g[g.ataque != "Benign"].groupby("ataque")}}
    PERFIL.parent.mkdir(parents=True, exist_ok=True)
    PERFIL.write_text(json.dumps(sale, ensure_ascii=False, indent=1)+"\n", encoding="utf-8")
    print(json.dumps(sale, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
