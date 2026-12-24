"""Prueba del lector de inventario con archivos generados localmente."""
import gzip
import hashlib
import io
import tarfile

import pytest

from eval.check_apt3 import inspect_archive


def archive(tmp_path, content):
    data = io.BytesIO()
    with tarfile.open(fileobj=data, mode="w:gz") as tar:
        member = tarfile.TarInfo("events.json")
        member.size = len(content)
        tar.addfile(member, io.BytesIO(content))
    path = tmp_path / "test.gz"
    path.write_bytes(data.getvalue() + b"\n")
    return path, hashlib.sha256(path.read_bytes()).hexdigest()


def test_extra_byte_is_excluded_only_for_expected_hash(tmp_path):
    path, sha = archive(tmp_path, b'{"@timestamp":"t","event_data":{}}\n{"@timestamp":"t","user_data":{}}\n'
                                  b'{"@timestamp":"t"}\n')
    result = inspect_archive(path, sha, "event_data")
    assert result["lines"] == 3
    assert result["with_timestamp_and_field"] == result["only_user_data"] == result["other_schema"] == 1
    assert hashlib.sha256(path.read_bytes()).hexdigest() == sha
    with pytest.raises(ValueError, match="distinto"):
        inspect_archive(path, "otra", "winlog")


@pytest.mark.parametrize("line", [b'{}', b'{"broken":'])
def test_invalid_record_stops_inventory(tmp_path, line):
    path, sha = archive(tmp_path, line)
    with pytest.raises(ValueError, match="línea 1"):
        inspect_archive(path, sha, "winlog")


def test_gzip_crc_is_checked(tmp_path):
    path, _ = archive(tmp_path, b'{"@timestamp":"t"}')
    raw = bytearray(path.read_bytes())
    raw[-9] ^= 1
    path.write_bytes(raw)
    with pytest.raises(gzip.BadGzipFile):
        inspect_archive(path, hashlib.sha256(raw).hexdigest(), "winlog")
