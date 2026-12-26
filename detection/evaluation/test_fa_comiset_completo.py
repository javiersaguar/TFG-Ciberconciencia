import gzip

from detection.evaluation.fa_comiset_completo import procesar


def linea(ident, evento, dia="2022-07-01", canal="Microsoft-Windows-Sysmon/Operational", destino=""):
    return (f'{{"_id":"{ident}","_source":{{"host_name":"pc1","log_name":"{canal}","event_id":{evento},'
            f'"record_number":"{ident}","event_original_time":"{dia}T09:10:11.000Z","target_process_path":"{destino}"}}}}\n').encode()


def test_solo_descarta_accesos_que_no_van_a_lsass():
    guardadas = [linea(1, 1), linea(2, 10, destino="c:\\\\windows\\\\system32\\\\LSASS.exe"), linea(4, 4624, canal="Security")]
    trozo = guardadas[0] + guardadas[1] + linea(3, 10, destino="c:\\\\windows\\\\explorer.exe") + guardadas[2] + b"rota\n"
    cuenta, fallos, copiadas, ids, _, salida = procesar(trozo)
    (clave, datos), = salida.items()
    assert gzip.decompress(datos) == b"".join(guardadas)
    assert copiadas[clave] == 3 and len(ids) == 4
    assert cuenta[(*clave, "sysmon-10")] == 2 and cuenta[(*clave, "otros")] == 1
    assert fallos == {"sin_host_canal_tiempo_o_evento": 1}


def test_separa_por_dia_y_hora():
    salida = procesar(linea(1, 1) + linea(2, 1, dia="2022-07-08"))[-1]
    assert {(d, h) for _, d, h in salida} == {("2022-07-01", "09"), ("2022-07-08", "09")}
