"""Mando D2. Un reloj por sesión. Solo controla la presentación de resultados locales."""
import argparse
import html
import ipaddress
import re
import json
import random
import secrets
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from catalog import ROOT, catalog

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "data/demo/d2-libs"))
PORTAL = ROOT / "data/demo/portal"
SPEEDS = (0, 1, 5, 10, 30)


class Session:
    def __init__(self, cases):
        self.cases = cases
        self.missing = []
        for key, message in (
            ("C01","APT29 día 1 · Genera una sesión verificada de D1 con view.json y result.json."),
            ("C02","APT29 día 2 · Falta el inventario histórico del grafo."),
            ("B01","VM · Falta el informe histórico de correlación del laboratorio."),
            ("V01","Variantes · Falta la exportación SQL de P1."),
        ):
            if key not in cases:
                self.missing.append(message)
        self.queue = []
        self.history = []
        self.speed = 5
        self.blind = False
        self.seed = 42
        self.revision = 0
        self.load(next(iter(cases)))

    def load(self, key):
        if key not in self.cases:
            raise ValueError
        self.key = key
        self.remaining = None
        self.answer = None
        self.position = -1
        self.status = "ready"
        self.run = secrets.token_hex(3).upper()
        self.deadline = None

    @property
    def steps(self):
        return self.cases[self.key]["steps"]

    def schedule(self, now):
        self.deadline = now + 30 / self.speed if self.speed and self.status == "playing" else None

    def advance(self, now, auto):
        self.remaining = None
        self.position += 1
        if self.position == len(self.steps)-1:
            self.status = "finished"
            self.history = [(self.key, self.run), *self.history][:10]
        else:
            waiting = "options" in self.steps[self.position]
            self.status = "playing" if auto and self.speed and not waiting else "paused"
        self.schedule(now)

    def tick(self, now):
        while self.deadline is not None and now >= self.deadline:
            self.advance(self.deadline, True)
            self.revision += 1

    def act(self, op, value, now):
        if self.position >= 0 and "options" in self.steps[self.position] and op in ("play","next","answer"):
            if op != "answer" or type(value) is not int or value not in (0,1):
                raise ValueError
            self.answer = value
            self.advance(now, False)
        elif op == "play" and self.status != "playing":
            if self.status == "finished":
                self.load(self.key)
            if self.position < 0 or not self.speed:
                self.advance(now, True)
            else:
                self.status = "playing"
                self.schedule(now)
                if self.remaining is not None:
                    self.deadline = now + self.remaining
                    self.remaining = None
        elif op == "pause" and self.status == "playing":
            self.remaining = self.deadline - now
            self.status = "paused"
            self.schedule(now)
        elif op == "next" and self.status != "finished":
            self.advance(now, False)
        elif op == "back" and self.position >= 0:
            self.remaining = None
            self.position -= 1
            self.answer = None
            self.status = "paused" if self.position >= 0 else "ready"
            self.schedule(now)
        elif op == "reset":
            self.load(self.key)
        elif op == "speed" and type(value) is int and value in SPEEDS:
            self.remaining = None
            self.speed = value
            if not value and self.status == "playing":
                self.status = "paused"
            self.schedule(now)
        elif op == "blind" and type(value) is bool:
            self.blind = value
        elif op == "select" and self.status != "playing" and isinstance(value, str):
            self.load(value)
        elif op == "random" and self.status != "playing" and type(value) is int and 0 <= value <= 999999:
            self.seed = value
            self.load(random.Random(value).choice(sorted(self.cases)))
        elif op == "enqueue" and isinstance(value, str) and value in self.cases and len(self.queue) < 12:
            self.queue.append(value)
        elif op == "remove" and type(value) is int and 0 <= value < len(self.queue):
            self.queue.pop(value)
        elif op == "dequeue" and self.queue and self.status != "playing":
            self.load(self.queue.pop(0))
        else:
            raise ValueError
        self.revision += 1

    def snapshot(self, control):
        case = self.cases[self.key]
        masked = self.blind and not control and self.status != "finished"
        steps = [{k:v for k,v in step.items() if k != "feedback"} for step in self.steps[:self.position+1]]
        if self.answer is not None:
            decision = self.steps[-2]
            steps[-1]["detail"] = decision["options"][self.answer] + ". " + decision["feedback"][self.answer]
        if masked:
            steps = [dict(title="Pista del caso", tag="Observación", time=s["time"], hosts=s["hosts"],
                          detail=s["detail"] if s["tag"] in ("Contexto", "Supuesto", "Alertas", "Decisión") else
                          "Revisa los equipos y la secuencia. La conclusión aparecerá al final.") for s in steps]
        state = dict(run=self.run, revision=self.revision, speed=self.speed, blind=self.blind,
                     status=self.status, total=len(self.steps), steps=steps,
                     title="Caso a ciegas" if masked else case["title"],
                     source="Ejercicio ficticio" if masked and self.key.startswith(("F","R")) else
                            "Resultado precalculado" if masked else case["source"])
        if not masked:
            state["caseId"] = self.key
        if control:
            # Qué viene después, solo para quien presenta: ni llega a la pantalla ni adelanta el desenlace de una opción.
            after = self.steps[self.position+1] if self.status != "finished" else None
            state.update(next=after and {k: after[k] for k in ("title", "hosts", "tag")},
                         id=self.key, missing=self.missing, queue=self.queue.copy(), history=self.history.copy(), seed=self.seed,
                         catalog=[dict(id=k, title=v["title"], group=v["group"], source=v["source"],
                                       total=len(v["steps"]), keywords=" ".join(s["hosts"]+" "+s["tag"] for s in v["steps"])) for k, v in self.cases.items()])
        return state


def qr(url):
    try:
        import qrcode
    except ImportError:
        return "<p>Falta el paquete qrcode para dibujar el código. Copia el enlace.</p>"
    code = qrcode.QRCode(border=4)
    code.add_data(url)
    matrix = code.get_matrix()
    path = "".join(f"M{x} {y}h1v1h-1z" for y, row in enumerate(matrix) for x, bit in enumerate(row) if bit)
    return f'<svg class="qr" role="img" aria-label="Código QR del mando" viewBox="0 0 {len(matrix)} {len(matrix)}"><path d="{path}"/></svg>'


def connect_page(base, tokens, alone):
    """Los dos pasos para empezar: la pantalla en este equipo y el mando en la mano."""
    remote, viewer = (html.escape(f"{base}/#{tokens[role]}") for role in ("control", "screen"))
    portal = html.escape(f"{base}/demo#{tokens['screen']}")
    code = qr(f"{base}/#{tokens['control']}")
    if (PORTAL / "demo.html").is_file():
        screen = f"""<p>Ábrela en este equipo y pásala al proyector.</p>
<a class="fuerte" data-rol="pantalla" href="{portal}" target="_blank" rel="noopener">Abrir la pantalla</a>
<a data-rol="sencilla" href="{viewer}" target="_blank" rel="noopener">Versión sencilla, sin mapa</a>"""
    else:
        screen = f"""<p>Falta compilar el mapa 2D y 3D: ejecuta npm run build:demo en frontend. Mientras tanto, hay una versión sencilla.</p>
<a class="fuerte" data-rol="sencilla" href="{viewer}" target="_blank" rel="noopener">Abrir la versión sencilla</a>"""
    # Un código con la dirección 127.0.0.1 no le sirve a un móvil.
    phone = f"""<p>Este servicio solo se ve desde este equipo. Para usar el móvil, vuelve a abrir el lanzador y elige la dirección de tu Wi-Fi.</p>
<a class="fuerte" data-rol="mando" href="{remote}" target="_blank" rel="noopener">Abrir el mando aquí</a>""" if alone else f"""<p>Escanéalo con el móvil, en la misma red Wi-Fi.</p>
{code}
<a data-rol="mando" href="{remote}" target="_blank" rel="noopener">Abrir el mando aquí</a>
<details><summary>Enlace para otro portátil</summary><code>{remote}</code></details>"""
    return f"""<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark"><title>Conectar · Demo Lab</title><link rel="icon" href="/logo.svg"><link rel="stylesheet" href="/app.css"></head>
<body><main class="conectar"><h1>Conecta la pantalla y el mando</h1>
<div><section><h2>Pantalla</h2>{screen}</section>
<section><h2>Mando</h2>{phone}</section></div>
<p>No enseñes esta página ni la grabes: sus enlaces dan el control de la sesión. Van por HTTP sin cifrar, así que usa una red de confianza. Caducan al cerrar la consola.</p>
</main></body></html>"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, body, mime="application/json", status=200):
        if not isinstance(body, bytes):
            body = body.encode()
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        policy = "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
        if self.path == "/demo":
            policy += "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:"
        self.send_header("Content-Security-Policy", policy)
        self.end_headers()
        self.wfile.write(body)

    def handle_request(self, post=False):
        ip, port = self.server.server_address
        allowed = {f"{ip}:{port}"}
        if ip == "127.0.0.1":
            allowed.add(f"localhost:{port}")
        if self.headers.get("Host") not in allowed:
            return self.reply("{}", status=403)
        if not post:
            if self.path == "/demo" and (PORTAL / "demo.html").is_file():
                return self.reply((PORTAL / "demo.html").read_bytes(), "text/html")
            if re.fullmatch(r"/assets/[A-Za-z0-9._-]+[.](js|css|woff2)", self.path):
                asset = PORTAL / self.path[1:]
                if asset.is_file() and not asset.is_symlink():
                    mime = {".js":"text/javascript", ".css":"text/css", ".woff2":"font/woff2"}
                    return self.reply(asset.read_bytes(), mime[asset.suffix])
            assets = {"/": ("index.html","text/html"), "/app.js": ("app.js","text/javascript"),
                      "/app.css": ("app.css","text/css"), "/logo.svg": (ROOT/"frontend/public/favicon.svg","image/svg+xml")}
            if self.path in assets:
                file, mime = assets[self.path]
                return self.reply((HERE / file).read_bytes(), mime)
            if self.path == "/connect" and ip == "127.0.0.1":
                return self.reply(connect_page(f"http://{self.server.remote}:{port}", self.server.tokens, self.server.remote == ip), "text/html")
        if self.path not in (("/command",) if post else ("/state", "/demo-state")):
            return self.reply("{}", status=404)
        key = self.headers.get("Authorization", "").encode()
        role = next((k for k,t in self.server.tokens.items() if secrets.compare_digest(key, ("Bearer "+t).encode())), None)
        if not role or post and role != "control" or self.path == "/demo-state" and role != "screen":
            return self.reply("{}", status=403)
        try:
            if post:
                size = int(self.headers.get("Content-Length",0))
                if not 0 < size <= 1024:
                    raise ValueError
                cmd = json.loads(self.rfile.read(size))
                if not isinstance(cmd,dict) or type(cmd.get("revision")) is not int:
                    raise ValueError
            with self.server.lock:
                state = self.server.state
                now = time.monotonic()
                state.tick(now)
                status = 200
                if post:
                    if cmd["revision"] != state.revision:
                        status = 409
                    else:
                        state.act(cmd.get("op"), cmd.get("value"), now)
                payload = json.dumps(state.snapshot(role=="control"))
            self.reply(payload, status=status)
        except (ValueError, RecursionError):
            self.reply("{}", status=400)

    do_GET = handle_request

    def do_POST(self):
        self.handle_request(True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--lan", help="Dirección IPv4 privada del equipo anfitrión")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    hosts = ["127.0.0.1"]
    if args.lan:
        addr = ipaddress.IPv4Address(args.lan)
        if not any(addr in ipaddress.ip_network(n) for n in ("10.0.0.0/8","172.16.0.0/12","192.168.0.0/16")):
            parser.error("Usa una dirección privada de la LAN")
        hosts.append(str(addr))
    state, lock = Session(catalog()), threading.Lock()
    state.speed = 0  # en directo se avanza a mano, el avance automático se elige en el mando
    tokens = {k:secrets.token_urlsafe(24) for k in ("control","screen")}
    servers = []
    for host in hosts:
        srv = ThreadingHTTPServer((host,args.port), Handler)
        srv.state, srv.lock, srv.tokens, srv.remote = state, lock, tokens, hosts[-1]
        servers.append(srv)
    for srv in servers:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{args.port}/connect"
    print(f"{len(state.cases)} casos · {url} · Ctrl+C para cerrar", flush=True)
    if args.open:
        webbrowser.open(url)
    try:
        while True:
            time.sleep(0.1)
            with lock:
                state.tick(time.monotonic())
    except KeyboardInterrupt:
        for srv in servers:
            srv.shutdown()
            srv.server_close()


if __name__ == "__main__":
    main()
