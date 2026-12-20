"""Pruebas deterministas del mando. No requieren el servidor de F6."""
import http.client
import json
import threading
import unittest
from pathlib import Path
import sys
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from server import Handler, Session, ThreadingHTTPServer, catalog, connect_page


class Controls(unittest.TestCase):
    def setUp(self):
        self.cases = catalog()
        self.s = Session(self.cases)

    def test_all_cases_end(self):
        for key, case in self.cases.items():
            with self.subTest(case=key):
                self.s.act("select",key,0)
                self.s.act("play",None,0)
                self.s.tick(500)
                if key.startswith("R"):
                    self.assertEqual(self.s.status,"paused")
                    self.assertNotIn("feedback",str(self.s.snapshot(True)))
                    self.s.act("answer",0,501)
                self.assertEqual(self.s.status,"finished")
                self.assertEqual(len(self.s.snapshot(False)["steps"]),len(case["steps"]))

    def test_pause_resume_and_back(self):
        self.s.act("play",None,0)
        self.s.act("pause",None,3)
        self.s.tick(50)
        self.assertEqual(self.s.position,0)
        self.s.act("play",None,50)
        self.s.tick(53)
        self.assertEqual(self.s.position,1)
        self.s.act("back",None,56)
        self.assertEqual(self.s.position,0)
        old=self.s.run
        self.s.act("reset",None,60)
        self.assertNotEqual(old,self.s.run)
        self.assertEqual(self.s.position,-1)

    def test_decisions(self):
        self.s.act("select","R03",0)
        self.s.act("play",None,0)
        self.s.tick(100)
        for op in ("play","next","answer"):
            with self.assertRaises(ValueError):
                self.s.act(op,None,101)
        self.s.act("answer",1,102)
        self.assertIn("recuperación",self.s.snapshot(False)["steps"][-1]["detail"])

    def test_seed_and_queue(self):
        self.s.act("random",421,0)
        first=self.s.key
        self.s.act("random",421,0)
        self.assertEqual(self.s.key,first)
        self.s.act("enqueue","R02",0)
        self.s.act("dequeue",None,0)
        self.assertEqual(self.s.key,"R02")
        for op,val in (("speed",6),("select","unknown"),("remove",-1),("random",-1),("execute","")):
            with self.assertRaises(ValueError):
                self.s.act(op,val,0)

    def test_blind(self):
        self.s.act("select","R01",0)
        self.s.act("blind",True,0)
        self.s.act("play",None,0)
        screen=self.s.snapshot(False)
        self.assertNotIn("catalog",screen)
        self.assertNotIn("queue",screen)
        self.assertNotIn("R01",str(screen))
        self.assertEqual(screen["title"],"Caso a ciegas")
        self.assertNotEqual(self.s.snapshot(True)["title"],screen["title"])

    def test_next_only_for_the_presenter(self):
        self.s.act("select","R02",0)
        self.assertEqual(self.s.snapshot(True)["next"]["title"],self.cases["R02"]["steps"][0]["title"])
        self.assertNotIn("next",self.s.snapshot(False))
        self.s.act("next",None,0)
        self.s.act("next",None,0)
        # En una decisión se anuncia qué viene, no cómo acaba cada opción.
        self.assertEqual(set(self.s.snapshot(True)["next"]),{"title","hosts","tag"})
        self.s.act("answer",0,0)
        self.assertIsNone(self.s.snapshot(True)["next"])


class Connect(unittest.TestCase):
    tokens={"control":"clave-mando","screen":"clave-pantalla"}

    def test_each_device_gets_its_link(self):
        for alone,base in ((False,"http://192.168.1.20:8765"),(True,"http://127.0.0.1:8765")):
            with self.subTest(alone=alone):
                screen,remote=connect_page(base,self.tokens,alone).split("<h2>Mando</h2>")
                self.assertIn(f"{base}/#clave-pantalla",screen)
                self.assertNotIn("clave-mando",screen)
                self.assertIn(f'data-rol="mando" href="{base}/#clave-mando"',remote)
                self.assertNotIn("clave-pantalla",remote)
                # Un móvil no llega a 127.0.0.1: sin Wi-Fi no se le ofrece el código.
                self.assertEqual("Escanéalo" in remote,not alone)

    def test_without_portal_build(self):
        with patch("server.PORTAL",Path("/sin-compilar")):
            page=connect_page("http://127.0.0.1:8765",self.tokens,True)
        self.assertIn("npm run build:demo",page)
        self.assertNotIn('data-rol="pantalla"',page)
        self.assertIn('data-rol="sencilla"',page)


class Access(unittest.TestCase):
    def test_roles_and_stale_command(self):
        with ThreadingHTTPServer(("127.0.0.1",0),Handler) as srv:
            srv.tokens={"control":"one","screen":"two"}
            srv.state,srv.lock=Session(catalog()),threading.Lock()
            srv.remote="127.0.0.1"
            thread=threading.Thread(target=srv.serve_forever,daemon=True)
            thread.start()
            def call(path,token="",cmd=None,host=None):
                con=http.client.HTTPConnection(*srv.server_address,timeout=3)
                headers={"Authorization":"Bearer "+token}
                if host: headers["Host"]=host
                con.request("POST" if cmd else "GET",path,json.dumps(cmd) if cmd else None,headers)
                r=con.getresponse()
                r.read()
                con.close()
                return r.status
            try:
                self.assertEqual(call("/connect",host="elsewhere"),403)
                self.assertEqual(call("/state"),403)
                self.assertEqual(call("/state","two"),200)
                cmd={"op":"next","revision":0}
                self.assertEqual(call("/command","two",cmd),403)
                self.assertEqual(call("/command","one",cmd),200)
                self.assertEqual(call("/command","one",cmd),409)
                self.assertEqual(srv.state.position,0)
                self.assertEqual(call("/command","one",{"op":"run","revision":1}),400)
            finally:
                srv.shutdown()


if __name__=="__main__":
    unittest.main()
