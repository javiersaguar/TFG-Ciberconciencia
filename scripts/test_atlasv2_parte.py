"""Un ATLASv2 en miniatura: del revés, con días repetidos y con lo que se deja fuera."""
import gzip
import io
import json
import tarfile

from scripts.atlasv2_parte import partir


def xml(*numeros):
    return ("<Events>"+"".join(
        f"<Event xmlns='http://schemas.microsoft.com/win/2004/08/events/event'><System><Provider Name='p'/><EventID>1</EventID><Level>4</Level>"
        f"<Keywords>0x0</Keywords><TimeCreated SystemTime='2022-07-15T13:00:{n:02}.0Z'/><EventRecordID>{n}</EventRecordID><Channel>c</Channel>"
        "<Computer>pc</Computer></System></Event>" for n in numeros)+"</Events>").encode()


def test_ordena_junta_y_descarta(tmp_path):
    contenido = {
        "attack/h1/msft-security/msft-security-h1-s1.xml": xml(3, 2, 1),
        "attack/h1/msft-security/groundtruth/h1_s1": b"2",
        "attack/h1/firefox/firefox-h1-s1": b"no",
        "benign/h1/sysmon/sysmon-h1-benign-2.xml": xml(5, 4, 3, 2),
        "benign/h1/sysmon/sysmon-h1-benign-1.xml": xml(3, 2),
        "benign/h1/cbc-edr-alerts/alertas.jsonl": b"{}",
    }
    with tarfile.open(tmp_path/"a.tar.gz", "w:gz") as comprimido:
        for nombre, datos in [("LEEME", b""), ("src/src.zip", b""), *((f"data/{n}", d) for n, d in contenido.items())]:
            ficha = tarfile.TarInfo(f"atlasv2/{nombre}")
            ficha.size = len(datos)
            comprimido.addfile(ficha, io.BytesIO(datos))
    for _ in range(2):   # La segunda vez no cambia nada
        partir(tmp_path/"a.tar.gz", tmp_path/"sale")
        sale = {str(f.relative_to(tmp_path/"sale")): f.read_bytes() for f in (tmp_path/"sale").rglob("*") if f.is_file()}
        numeros = {n: [json.loads(linea)["RecordNumber"] for linea in gzip.decompress(d).splitlines()] for n, d in sale.items() if n.endswith(".gz")}
        assert numeros == {"registros/ataque/h1/security/msft-security-h1-s1.jsonl.gz": [1, 2, 3],
                           "registros/normal/h1/sysmon/sysmon-h1-benign.jsonl.gz": [2, 3, 4, 5]}
        assert sale.keys()-numeros == {"etiquetas/ataque/h1/msft-security/h1_s1", "alertas/normal/h1/cbc-edr-alerts/alertas.jsonl"}
