"""Ensayo breve en primer plano con un caso ficticio y dos interfaces del anfitrión."""
import argparse
from http.client import HTTPConnection
from ipaddress import IPv4Address, ip_network
from secrets import token_urlsafe
import threading
import json

from server import Handler, Session, ThreadingHTTPServer, catalog


def test_interfaces(host="127.0.0.2"):
    if not any(IPv4Address(host) in ip_network(net) for net in
               ("127.0.0.0/8","10.0.0.0/8","172.16.0.0/12","192.168.0.0/16")):
        raise ValueError("Se necesita una interfaz privada")
    state = Session({"F01":catalog()["F01"]})
    lock = threading.Lock()
    tokens = {"control":token_urlsafe(24), "screen":token_urlsafe(24)}
    with ThreadingHTTPServer(("127.0.0.1",0), Handler) as local, ThreadingHTTPServer(
            (host,local.server_port), Handler) as remote:
        for srv in (local,remote):
            srv.state,srv.lock,srv.tokens,srv.remote = state,lock,tokens,host
            threading.Thread(target=srv.serve_forever,daemon=True).start()

        def request(address, route, role, cmd=None):
            client = HTTPConnection(address,local.server_port,timeout=3)
            try:
                client.request("POST" if cmd else "GET",route,json.dumps(cmd) if cmd else None,
                               {"Authorization":"Bearer "+tokens[role]})
                response = client.getresponse()
                return response.status,response.read()
            finally:
                client.close()

        try:
            assert request(host,"/connect","control")[0] == 404
            assert request(host,"/command","control",{"revision":0,"op":"next"})[0]==200
            status, body = request("127.0.0.1","/state","screen")
            assert status==200 and len(json.loads(body)["steps"])==1
        finally:
            remote.shutdown()
            local.shutdown()


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--interface",default="127.0.0.2")
    test_interfaces(parser.parse_args().interface)
    print("OK · dos interfaces del mismo anfitrión, sesión compartida y emparejamiento local")
