"""Pruebas sin Docker, red ni datos externos. Todos los ejemplos son artificiales."""
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

import orjson
import zstandard as zstd

from . import common
from .emit import Broker, Times, VirtualClock, emit, prefetch
from .extract import inflate, scanner, selected_lines
from .prepare import HOUR, SECOND, host_id, prepare_host, write_series
from .timeline import Event, Rename, plan, replicas, rotated, window


def document(host="machine01", uid="A", record=12, second=2):
    return orjson.dumps({"_id": uid, "_source": {
        "host_name": host, "log_name": "Microsoft-Windows-Sysmon/Operational",
        "event_original_time": f"2022-07-06T06:00:{second:02}.000Z", "event_id": 10,
        "record_number": record, "TargetImage": "test.exe",
        "peer": ["MACHINE02.example", "machine010"]}})


def sample(offset, n):
    return Event(offset, "D", n, 123, b"host", b"{}", "source")


class Files(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_scan_across_blocks_and_final_line(self):
        fn = scanner(self.root)
        data = b"ignored\n" + document() + b"\n" + b"2022-07-06T08\n" + document(second=3)
        for width in (1, 17, 32, 63, 512, len(data)):
            report = {}
            blocks = (data[i:i+width] for i in range(0, len(data), width))
            hits = list(selected_lines(blocks, fn, report))
            # Las líneas partidas solo llevan un prefiltro por fecha.
            actual = [(n, v) for n, v in hits if b"T06" in v]
            self.assertEqual(actual, [(2, document()), (4, document(second=3))])
            self.assertEqual(report["lines"], 4)

    def test_zip_crc_and_hash(self):
        path = self.root / "example.zip"
        body = b"2022-07-06T06" * 800000
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("data", body)
        report = {}
        self.assertEqual(b"".join(inflate(path, report)), body)
        self.assertEqual(report["zip_sha256"], common.sha(path))
        data = bytearray(path.read_bytes())
        data[data.index(b"PK\x01\x02") + 16] ^= 1
        path.write_bytes(data)
        with self.assertRaisesRegex(ValueError, "CRC"):
            list(inflate(path, {}))

    def test_external_only(self):
        with patch.object(common, "DISK", self.root):
            with self.assertRaisesRegex(ValueError, "disco externo"):
                common.new_dir("demo", 1)

    def host(self, docs, expected=None):
        host = host_id("machine01")
        path = self.root / f"06-{host}.zst"
        records = b"".join(b"%d\t" % n + d + b"\n" for n, d in enumerate(docs, 10))
        path.write_bytes(zstd.ZstdCompressor().compress(records))
        folder = self.root / "out"
        folder.mkdir(exist_ok=True)
        return prepare_host(self.root, folder, {"host": host, "hora": 6, "copiados": 0,
                            "tipos": {"sysmon-10": expected or len(docs)}}, common.sha(path))

    def test_sorted_and_duplicate(self):
        info = self.host([document(), document(), document(uid="B", record=3, second=1)])
        self.assertEqual((info["count"], info["duplicates"], info["backwards"]), (2, 1, 1))
        self.assertEqual([r[1] for r in window(self.root/"out", info, 0, HOUR)], [12, 10])

    def test_collision_mismatch_and_zone(self):
        for changed in (document(uid="B"), document(record=2)):
            with self.assertRaisesRegex(ValueError, "Colisión"):
                self.host([document(), changed])
        with self.assertRaisesRegex(ValueError, "Zona"):
            self.host([document().replace(b"000Z", b"000")])
        with self.assertRaisesRegex(ValueError, "E0.4"):
            self.host([document()], expected=5)

    def test_rotate_without_loss(self):
        info = write_series(self.root/"a.zst", [(0, 1, b"a"), (60*SECOND, 2, b"b"), (HOUR-1, 3, b"c")])
        self.assertEqual([r[2] for r in rotated(self.root, info, 1, 0, HOUR)], [3, 1, 2])
        self.assertEqual([r[2] for r in rotated(self.root, info, 0, 0, 60*SECOND)], [1])
        self.assertEqual([r[2] for r in rotated(self.root, info, 0, 60*SECOND, HOUR)], [2, 3])

    def test_mix(self):
        manifest = {"schema": 1, "series": []}
        for i in range(13):
            name = f"machine{i:02}"
            info = write_series(self.root/f"h{i}.zst", [(600 * SECOND, 100+i, document(host=name))])
            info.update(host=host_id(name), hour=6, utc_start="2022-07-06T06:00:00+00:00")
            manifest["series"].append(info)
        raw = b'{"Hostname": "original"}'
        info = write_series(self.root/"apt29.zst", [(600 * SECOND, 15, raw)])
        info.update(dataset="SDWIN", first_us=123000)
        manifest["control"] = info
        args = (self.root, manifest, "mixed", 6, 50, 5202, 0, 3600)
        stream, groups, expected = plan(*args)
        events = list(stream)
        self.assertEqual(len(events), 51)
        self.assertEqual(len({e.key for e in events}), 51)
        self.assertEqual(sum(expected.values()), 51)
        self.assertEqual([len(g["hosts"]) for g in groups], [13,13,13,11])
        self.assertEqual([e for e in events if e.dataset == "SDWIN"],
                         [Event(600*SECOND, "SDWIN", 15, 123, b"original", raw, "otrf-security-datasets")])
        self.assertEqual(events, list(plan(*args)[0]))
        (self.root/"apt29.zst").write_bytes(b"corrupt")
        with self.assertRaisesRegex(ValueError, "alterada"):
            plan(*args)


class Schedule(unittest.TestCase):
    def test_aliases_and_ids(self):
        names = {"abc": "machine01", "xyz": "machine02"}
        event = orjson.loads(Rename(names, 2).apply(document(), "e52-02-abc"))
        self.assertEqual(event["_source"]["peer"], ["e52-02-xyz.example", "machine010"])
        self.assertEqual(event["_id"], "e52-02-A")
        self.assertNotEqual(list(replicas(list(names), 4, 1)), list(replicas(list(names), 4, 2)))

    def test_pauses_and_speed(self):
        stream = [sample(5*SECOND, 1), sample(130*SECOND, 2)]
        a, b = [emit(stream, 150, speed) for speed in (1, 2)]
        self.assertEqual(a["logical_sha256"], b["logical_sha256"])
        self.assertEqual(a["duration_ns"], 150_000_000_000)
        self.assertEqual(b["duration_ns"], 75_000_000_000)
        self.assertEqual(emit([], 5, 1)["duration_ns"], 5_000_000_000)
        with self.assertRaisesRegex(ValueError, "desordenado"):
            emit(list(reversed(stream)), 150, 1)

    def test_producer_backpressure(self):
        clock = VirtualClock()

        class Fake:
            calls = []
            def poll(self, seconds=0):
                if seconds:
                    clock.sleep(.4)

            def send(self, event):
                self.calls.append(clock.monotonic_ns())
                if len(self.calls) == 1:
                    raise BufferError

            def finish(self):
                return {"ack": {"count": 2}}

        broker = Fake()
        result = emit([sample(0, 1),sample(SECOND, 2)], 3, 1, broker, clock)
        self.assertEqual(broker.calls, [0, 400000000, 1000000000])
        self.assertFalse(result["timing_valid"])
        self.assertEqual(result["backpressure"]["count"], 1)
        self.assertEqual(result["blocked_ms"], 400)
        self.assertEqual(result["send_delay"]["p99_ms"], 396)

    def test_prefetch_error(self):
        def broken():
            yield sample(0, 1)
            raise IOError("lectura")
        with self.assertRaisesRegex(IOError, "lectura"), prefetch(broken()) as stream:
            list(stream)

    def test_limits(self):
        with self.assertRaisesRegex(ValueError, "local"):
            Broker("example.invalid:9092", "raw.e52.demo")
        with self.assertRaisesRegex(ValueError, "topic"):
            Broker("127.0.0.1:39152", "raw.host.windows")
        values = Times()
        values.add(250000001)
        self.assertGreater(values.report()["p99_ms"], 250)


if __name__ == "__main__":
    unittest.main()
