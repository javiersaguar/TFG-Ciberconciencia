"""Prepara exclusivamente un bus vacío y emite la captura D1."""
import shutil
import subprocess
import sys
import zipfile

from confluent_kafka.admin import AdminClient, NewTopic
from tasks.common import BROKER, TOPICS


def main():
    admin = AdminClient({"bootstrap.servers": BROKER})
    topics = [NewTopic(name, parts, 1, config={"retention.ms": "-1"}) for name, parts in TOPICS.items()]
    for future in admin.create_topics(topics, request_timeout=60).values():
        future.result()
    with zipfile.ZipFile("/inputs/apt29.zip") as archive:
        entry, = [name for name in archive.namelist() if name.endswith(".json")]
        with archive.open(entry) as src, open("/tmp/day1.jsonl", "wb") as dst:
            shutil.copyfileobj(src, dst)
    subprocess.run([sys.executable, "-m", "pipeline.replay_dataset", "--brokers", BROKER,
                    "--file", "/tmp/day1.jsonl", "--dataset-id", "SDWIN-200501225525", "--speed", "0"], check=True)


if __name__ == "__main__":
    main()
