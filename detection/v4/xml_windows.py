"""De un evento en el XML de Windows a un registro con los nombres de campo de Windows. Es el formato de ATLASv2, el
que exporta el Visor de eventos y el que da wevtutil con cualquier .evtx.

  python -m detection.v4.xml_windows FICHERO.xml SALIDA.jsonl.gz
"""
import gzip
import json
import re
import sys
from xml.etree import ElementTree

ESPACIO = "{http://schemas.microsoft.com/win/2004/08/events/event}"
DECIMALES = re.compile(r"(\.\d{6})\d+")   # Windows da hasta nueve y Python lee seis


def nombre(elemento):
    return elemento.tag.rsplit("}", 1)[-1]


def aplanar(evento):
    sistema, datos, sueltos = evento.find(ESPACIO+"System"), {}, []
    for parte in evento:
        if nombre(parte) == "EventData":
            for dato in parte:
                if campo := dato.get("Name"):
                    datos[campo] = dato.text or ""
                elif dato.text:
                    sueltos.append(dato.text)
        elif nombre(parte) == "UserData":   # Un solo elemento con el nombre del evento y, dentro, los campos
            datos.update((nombre(dato), dato.text or "") for grupo in parte for dato in grupo)
    if sueltos:   # Los registros antiguos no ponen nombre a sus datos
        datos["Data"] = "\n".join(sueltos)

    def dato(etiqueta, atributo=None):
        elemento = sistema.find(ESPACIO+etiqueta)
        return None if elemento is None else elemento.get(atributo) if atributo else elemento.text
    return {**datos, "EventID": int(dato("EventID")), "Channel": dato("Channel"), "Hostname": dato("Computer"),
            "SourceName": dato("Provider", "Name"), "TimeCreated": DECIMALES.sub(r"\1", dato("TimeCreated", "SystemTime")),
            "RecordNumber": int(dato("EventRecordID")), "Keywords": dato("Keywords"), "Level": int(dato("Level"))}


def eventos(entrada):
    """Uno a uno y soltando lo leído: los ficheros pasan de un giga."""
    pasos = ElementTree.iterparse(entrada, events=("start", "end"))
    _, raiz = next(pasos)
    for paso, elemento in pasos:
        if paso == "end" and elemento.tag == ESPACIO+"Event":
            yield aplanar(elemento)
            raiz.clear()


if __name__ == "__main__":
    with open(sys.argv[1], "rb") as entrada, gzip.open(sys.argv[2], "wt", encoding="utf-8", compresslevel=6) as salida:
        print(sum(bool(salida.write(json.dumps(e, ensure_ascii=False)+"\n")) for e in eventos(entrada)), "registros")
