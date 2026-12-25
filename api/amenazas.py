"""Lo que se sabe de los atacantes, para la pantalla de Inteligencia: los grupos de ATT&CK con sus técnicas, campañas y
programas, lo que ML-2 leyó en los informes y los indicadores de ThreatFox.

Solo describe lo que hay en el grafo. El parecido entre un ataque y un grupo lo calcula el portal con las técnicas que han
saltado, y de los informes no sale su texto (los derechos son del editor): solo qué técnicas se encontraron.
"""
import ipaddress
import json
import re
from datetime import date, timedelta
from pathlib import Path

from cti.feeds.caducidad import VIDA_DIAS

GUARDADA = Path("eval/portal/amenazas.json")
ATTACK = "attack-19.2"        # la carga del grafo de la que salen las fichas oficiales
VIGENTE = "NOT coalesce({0}.revoked, false) AND NOT coalesce({0}.deprecated, false)"
RESUMEN_MAX = 280
FAMILIAS = 12
METODO = {"modelo": "model", "diccionario": "dictionary", "ambos": "both"}
BLOG = "https://www.microsoft.com/en-us/security/blog/"
URLS = {
    "MS-2020-03-05": "2020/03/05/human-operated-ransomware-attacks-a-preventable-disaster/",
    "MS-2020-12-18": "2020/12/18/analyzing-solorigate-the-compromised-dll-file-that-started-a-sophisticated-cyberattack-and-how-microsoft-defender-helps-protect/",
    "MS-2021-03-04": "2021/03/04/goldmax-goldfinder-sibot-analyzing-nobelium-malware/",
    "MS-2021-05-27": "2021/05/27/new-sophisticated-email-based-attack-from-nobelium/",
    "MS-2022-08-24": "2022/08/24/magicweb-nobeliums-post-compromise-trick-to-authenticate-as-anyone/",
    "MS-2023-04-18": "2023/04/18/nation-state-threat-actor-mint-sandstorm-refines-tradecraft-to-attack-high-value-targets/",
    "MS-2023-05-24": "2023/05/24/volt-typhoon-targets-us-critical-infrastructure-with-living-off-the-land-techniques/",
    "MS-2023-07-14": "2023/07/14/analysis-of-storm-0558-techniques-for-unauthorized-email-access/",
    "MS-2023-09-14": "2023/09/14/peach-sandstorm-password-spray-campaigns-enable-intelligence-collection-at-high-value-targets/",
    "MS-2023-10-25": "2023/10/25/octo-tempest-crosses-boundaries-to-facilitate-extortion-encryption-and-destruction/",
    "MS-2024-01-25": "2024/01/25/midnight-blizzard-guidance-for-responders-on-nation-state-attack/",
    "MS-2024-04-22": "2024/04/22/analyzing-forest-blizzards-custom-post-compromise-tool-for-exploiting-cve-2022-38028-to-obtain-credentials/",
    "MS-2024-05-15": "2024/05/15/threat-actors-misusing-quick-assist-in-social-engineering-attacks-leading-to-ransomware/",
    "MS-2024-09-26": "2024/09/26/storm-0501-ransomware-attacks-expanding-to-hybrid-cloud-environments/",
    "MS-2024-10-29": "2024/10/29/midnight-blizzard-conducts-large-scale-spear-phishing-campaign-using-rdp-files/",
}

GRUPOS = f"""
MATCH (g:IntrusionSet) WHERE g.external_id IS NOT NULL AND {VIGENTE.format('g')}
OPTIONAL MATCH (g)-[u:USES]->(t:Technique) WHERE $attack IN u.sources AND {VIGENTE.format('t')}
WITH g, collect(DISTINCT t.external_id) AS technique_ids
OPTIONAL MATCH (g)-[u:USES]->(s:Software) WHERE $attack IN u.sources AND {VIGENTE.format('s')}
RETURN g.external_id AS group_id, g.name AS name, g.aliases AS aliases, g.description AS description, technique_ids,
       collect(DISTINCT s.external_id) AS software_ids
ORDER BY toLower(name), group_id"""
# Lo que ATT&CK documenta en una campaña atribuida a un grupo también es del grupo: así lo cuenta su ficha.
CAMPANAS = f"""
MATCH (c:CtiCampaign)-[:ATTRIBUTED_TO]->(g:IntrusionSet) WHERE {VIGENTE.format('c')}
OPTIONAL MATCH (c)-[:USES]->(t:Technique) WHERE {VIGENTE.format('t')}
WITH g, c, collect(DISTINCT t.external_id) AS technique_ids
OPTIONAL MATCH (c)-[:USES]->(s:Software) WHERE {VIGENTE.format('s')}
RETURN g.external_id AS group_id, c.external_id AS campaign_id, c.name AS name, c.first_seen AS first_seen,
       c.last_seen AS last_seen, technique_ids, collect(DISTINCT s.external_id) AS software_ids
ORDER BY first_seen, campaign_id"""
LEIDO = """
MATCH (g:IntrusionSet)-[u:USES]->(t:Technique) WHERE any(f IN u.sources WHERE f STARTS WITH 'ml2-')
RETURN g.external_id AS group_id, t.external_id AS technique_id, u.confidence AS confidence, u.x_tfg_frases AS sentences,
       u.x_tfg_metodo AS method
ORDER BY confidence DESC, technique_id"""
PROGRAMAS = f"""
MATCH (s:Software) WHERE s.external_id IS NOT NULL AND {VIGENTE.format('s')}
OPTIONAL MATCH (s)<-[:SAME_AS]-(:Malware)<-[:INDICATES]-(i:Indicator)
RETURN s.external_id AS software_id, s.name AS name, s:Tool AS tool, count(i) AS indicators,
       count(CASE WHEN i.expired THEN NULL ELSE i END) AS active_indicators
ORDER BY toLower(name), software_id"""
MITIGACIONES = f"""
MATCH (m:Mitigation)-[r:MITIGATES]->(t:Technique)
WHERE {VIGENTE.format('m')} AND {VIGENTE.format('t')} AND {VIGENTE.format('r')}
RETURN m.external_id AS mitigation_id, m.name AS name, collect(DISTINCT t.external_id) AS technique_ids
ORDER BY mitigation_id"""
INFORMES = """
MATCH (r:Report)
OPTIONAL MATCH (r)-[:REFERS_TO]->(t:Technique)
WITH r, collect(DISTINCT t.external_id) AS technique_ids
OPTIONAL MATCH (r)-[:REFERS_TO]->(g:IntrusionSet)
RETURN r.x_tfg_informe AS report_id, r.name AS title, r.published AS published, g.external_id AS group_id, technique_ids
ORDER BY published, report_id"""
TIPOS = """
MATCH (i:Indicator)
RETURN i.x_ioc_type AS type, count(*) AS total, count(CASE WHEN i.expired THEN 1 END) AS expired,
       max(i.valid_from) AS newest, max(i.expiry_checked) AS checked
ORDER BY total DESC, type"""
CADUCAN = """
MATCH (i:Indicator) WHERE i.valid_until IS NOT NULL
RETURN i.x_ioc_type AS type, substring(i.valid_until, 0, 10) AS day, count(*) AS total"""
# Dos que se pueden comprobar para ver cómo se contesta: una dirección, que caduca pronto, y un fichero, que no.
EJEMPLOS = """
UNWIND [['S0154', 'ip:port'], ['S1087', 'sha256_hash']] AS par
MATCH (:Software {external_id: par[0]})<-[:SAME_AS]-(:Malware)<-[:INDICATES]-(i:Indicator {x_ioc_type: par[1]})
WITH par, i ORDER BY i.valid_from DESC, i.name
RETURN par[1] AS type, head(collect(i.name)) AS value"""
FAMILIAS_IOC = """
MATCH (i:Indicator)-[:INDICATES]->(m:Malware)
WITH m, count(i) AS total, count(CASE WHEN i.expired THEN 1 END) AS expired
OPTIONAL MATCH (m)-[:SAME_AS]->(s:Software)
RETURN m.name AS name, total, expired, s.external_id AS software_id
ORDER BY total DESC, toLower(name)"""
VALORES = "MATCH (i:Indicator) WHERE i.x_ioc_type IN $tipos RETURN DISTINCT toLower(i.name) AS valor"
BUSCAR = """
MATCH (i:Indicator) WHERE i.name IN $valores OR ($prefijo IS NOT NULL AND i.name STARTS WITH $prefijo)
OPTIONAL MATCH (i)-[:INDICATES]->(m:Malware)
OPTIONAL MATCH (m)-[:SAME_AS]->(s:Software)
RETURN i.name AS value, i.x_ioc_type AS type, m.name AS family, s.external_id AS software_id, i.confidence AS confidence,
       i.valid_from AS first_seen, i.valid_until AS valid_until, coalesce(i.expired, false) AS expired
ORDER BY expired, first_seen DESC, value
LIMIT 20"""

# Los ficheros (por su hash) y las direcciones que salen en los eventos guardados.
HASHES = """SELECT DISTINCT lower(arrayJoin(extractAll(raw, '"algorithm_id": [123], "value": "([0-9A-Fa-f]{32,64})"'))) AS valor
FROM tfg.events WHERE source_event_id IN ('1', '6', '7', '15', '23', '24', '26', '29') SETTINGS max_threads = 8"""
DIRECCIONES = """SELECT DISTINCT replaceRegexpOne(toString(assumeNotNull(arrayJoin([src_ip, dst_ip]))), '^::ffff:', '') AS valor
FROM tfg.events WHERE src_ip IS NOT NULL OR dst_ip IS NOT NULL SETTINGS max_threads = 8"""


def resumir(descripcion):
    """Las primeras frases de una ficha de ATT&CK, sin citas ni enlaces."""
    texto = re.sub(r"\(Citation:[^)]*\)", "", descripcion or "")
    texto = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", texto)
    texto = re.sub(r"\s+([.,;])", r"\1", " ".join(texto.split()))
    frases = re.split(r"(?<=[.!?])\s+(?=[A-Z])", texto)
    resumen = frases[0]
    for frase in frases[1:]:
        if len(resumen) + 1 + len(frase) > RESUMEN_MAX:
            break
        resumen += " " + frase
    return resumen


def _dia(fecha):
    return fecha[:10] if fecha else None


def grupos(consulta):
    """Los grupos con técnicas documentadas: las suyas, las de sus campañas y, aparte, lo que ML-2 leyó en los informes."""
    campanas, leido = {}, {}
    for c in consulta(CAMPANAS):
        campanas.setdefault(c["group_id"], []).append(c)
    for x in consulta(LEIDO):
        leido.setdefault(x["group_id"], []).append(
            {k: x[k] for k in ("technique_id", "confidence", "sentences")} | {"method": METODO[x["method"]]})
    salida = []
    for g in consulta(GRUPOS, attack=ATTACK):
        suyas = campanas.get(g["group_id"], [])
        if not g["technique_ids"] and not any(c["technique_ids"] for c in suyas):
            continue
        salida.append({
            "group_id": g["group_id"], "name": g["name"], "aliases": [a for a in g["aliases"] or [] if a != g["name"]],
            "summary": resumir(g["description"]), "technique_ids": sorted(g["technique_ids"]),
            "software_ids": sorted({*g["software_ids"], *(s for c in suyas for s in c["software_ids"])}),
            "campaigns": [{"campaign_id": c["campaign_id"], "name": c["name"], "first_seen": _dia(c["first_seen"]),
                           "last_seen": _dia(c["last_seen"]), "technique_ids": sorted(c["technique_ids"])} for c in suyas],
            "learned": leido.get(g["group_id"], [])})
    return salida


def vigentes(caducan, foto):
    """Cuántos de cada tipo siguen valiendo, semana a semana desde el día de la foto y hasta que no queda ninguno."""
    por_tipo = {}
    for f in caducan:
        por_tipo.setdefault(f["type"], []).append(((date.fromisoformat(f["day"]) - date.fromisoformat(foto)).days, f["total"]))
    salida = {}
    for tipo, dias in por_tipo.items():
        semanas = max(0, *(d for d, _ in dias)) // 7 + 2
        salida[tipo] = [sum(n for d, n in dias if d >= 7 * s) for s in range(semanas)]
    return salida


def indicadores(consulta):
    tipos, familias = consulta(TIPOS), consulta(FAMILIAS_IOC)
    enlazadas = [f for f in familias if f["software_id"]]
    foto = _dia(max(t["newest"] for t in tipos))
    vivos = vigentes(consulta(CADUCAN), foto)
    return {
        "source": "ThreatFox", "snapshot": foto, "checked_at": _dia(max(t["checked"] for t in tipos)),
        "total": sum(t["total"] for t in tipos), "expired": sum(t["expired"] for t in tipos),
        "types": [{"type": t["type"], "total": t["total"], "expired": t["expired"], "days": VIDA_DIAS.get(t["type"]),
                   "alive": vivos.get(t["type"], [])} for t in tipos],
        "families": len(familias), "top": familias[:FAMILIAS], "linked_families": len(enlazadas),
        "linked": sum(f["total"] for f in enlazadas),
        "examples": [e["value"].rsplit(":", 1)[0] if e["type"] == "ip:port" else e["value"] for e in consulta(EJEMPLOS)]}


def cruzar(consulta, eventos):
    """¿Sale algún indicador en los eventos guardados? Se comparan los hashes de los ficheros y las direcciones públicas."""
    def publica(valor):
        try:
            return ipaddress.ip_address(valor).is_global
        except ValueError:
            return False

    ficheros = {f["valor"] for f in eventos(HASHES)}
    direcciones = {f["valor"] for f in eventos(DIRECCIONES) if publica(f["valor"])}
    malos = {f["valor"] for f in consulta(VALORES, tipos=["md5_hash", "sha1_hash", "sha256_hash"])}
    remotos = {f["valor"].rsplit(":", 1)[0] for f in consulta(VALORES, tipos=["ip:port"])}
    return {"hashes": len(ficheros), "addresses": len(direcciones), "matches": sorted(ficheros & malos) + sorted(direcciones & remotos)}


def construir(consulta, eventos=None):
    """Todo junto. `consulta(cypher, **parametros)` lee el grafo y `eventos(sql)`, ClickHouse.

    Cruzar los indicadores con los eventos lee la base entera: sin `eventos` se da el último resultado guardado.
    """
    suyos = grupos(consulta)
    usados = {s for g in suyos for s in g["software_ids"]}
    visto = cruzar(consulta, eventos) if eventos else json.loads(GUARDADA.read_text(encoding="utf-8"))["indicators"]["seen"]
    return {
        "attack_version": ATTACK.removeprefix("attack-"), "groups": suyos,
        "software": [s for s in consulta(PROGRAMAS) if s["software_id"] in usados],
        "mitigations": [m | {"technique_ids": sorted(m["technique_ids"])} for m in consulta(MITIGACIONES)],
        "reports": [r | {"published": _dia(r["published"]), "url": BLOG + URLS[r["report_id"]] if r["report_id"] in URLS else None,
                         "technique_ids": sorted(r["technique_ids"])} for r in consulta(INFORMES)],
        "indicators": indicadores(consulta) | {"seen": visto}}


def buscar(consulta, valor):
    """Los indicadores con ese valor exacto. Una dirección sin puerto encuentra los de cualquiera de sus puertos."""
    valor = valor.strip()
    try:
        prefijo = f"{ipaddress.ip_address(valor)}:"
    except ValueError:
        prefijo = None
    return consulta(BUSCAR, valores=sorted({valor, valor.lower()}), prefijo=prefijo)
