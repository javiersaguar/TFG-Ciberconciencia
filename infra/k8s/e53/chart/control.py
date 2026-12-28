"""Preparación y comprobación del laboratorio efímero, sin telemetría real."""
import json
import socket
import sys
import time
from collections import Counter
from zlib import crc32

BROKER = "redpanda:29092"
TOPIC = "raw.host.windows"
MEMORY = "det.memory.v4"
GROUP = "zenit-v4"


def check(metadata, partitions):
    for topic in (TOPIC, MEMORY):
        if topic not in metadata or metadata[topic].error or len(metadata[topic].partitions) != partitions:
            raise ValueError(f"{topic} no tiene {partitions} particiones. Crea un laboratorio nuevo.")


def records(partitions, count):
    # La clave es siempre el equipo. Cubrimos todas las particiones con el CRC32 del productor.
    hosts = {}
    for i in range(1000):
        host = f"pc-{i}"
        hosts.setdefault(crc32(host.encode()) % partitions, host)
        if len(hosts) == partitions:
            break
    for i in range(count):
        host = hosts[i % partitions]
        yield host, {"Channel": "Security", "EventID": 4656, "Hostname": host, "ProcessId": "0x10",
                     "HandleId": hex(100 + i), "ObjectType": "File", "ObjectName": "C:\\ejemplo.txt",
                     "RecordNumber": i+1, "@timestamp": f"2020-05-02T10:00:{i:02}.000Z"}


def prepare(admin, partitions, count):
    from confluent_kafka import Producer
    from confluent_kafka.admin import NewTopic
    from detection.v4.servicio import crear_temas
    # Nunca ampliar un tema con estado previo ni repetir la precarga.
    admin.create_topics([NewTopic(TOPIC, partitions, 1, config={"retention.ms": "-1"})])[TOPIC].result(20)
    crear_temas(BROKER)
    check(admin.list_topics(timeout=15).topics, partitions)
    if count:
        producer = Producer({"bootstrap.servers": BROKER, "enable.idempotence": True, "partitioner": "consistent"})
        sent = Counter()

        def delivered(error, msg):
            if error:
                raise RuntimeError(error)
            sent[msg.partition()] += 1

        for host, event in records(partitions, count):
            producer.produce(TOPIC, json.dumps(event).encode(), key=host.encode(), callback=delivered,
                             headers={"dataset_id": "e53-sintetico", "line_no": str(event["RecordNumber"])})
        if producer.flush(20) or sent != Counter({p: count//partitions for p in range(partitions)}):
            raise RuntimeError(f"Envío incompleto o reparto inesperado: {sent}")
    print(json.dumps({"input": TOPIC, "memory": MEMORY, "partitions": partitions, "sent": count}))


def assigned(admin, partitions, readers):
    """Comprobar el reparto real del grupo antes de dar el servicio por listo."""
    from confluent_kafka import KafkaError, KafkaException
    deadline = time.monotonic() + 55
    while True:
        try:
            group = admin.describe_consumer_groups([GROUP], request_timeout=8)[GROUP].result(10)
        except KafkaException as error:
            # El grupo puede carecer de coordinador mientras los pods cargan las reglas.
            if (time.monotonic() >= deadline or error.args[0].code() not in
                    (KafkaError.NOT_COORDINATOR, KafkaError.COORDINATOR_NOT_AVAILABLE,
                     KafkaError.GROUP_ID_NOT_FOUND, KafkaError.COORDINATOR_LOAD_IN_PROGRESS)):
                raise
            time.sleep(2)
            continue
        assigned = [sorted(p.partition for p in member.assignment.topic_partitions if p.topic == TOPIC)
                    for member in group.members if member.assignment is not None]
        if (group.state.name == "STABLE" and len(assigned) == readers and all(assigned)
                and sorted(p for parts in assigned for p in parts) == list(range(partitions))):
            return sorted(assigned)
        if time.monotonic() > deadline:
            raise TimeoutError(f"Reparto incompleto: {assigned}")
        time.sleep(2)


def verify(admin, partitions, count, readers):
    from confluent_kafka import Consumer, TopicPartition
    from detection.v4.servicio import EVENTOS, RECHAZOS, PARTICIONES
    members = assigned(admin, partitions, readers)
    source = Consumer({"bootstrap.servers": BROKER, "group.id": GROUP, "enable.auto.commit": False})
    sink = Consumer({"bootstrap.servers": BROKER, "group.id": "e53-audit", "enable.auto.commit": False,
                     "isolation.level": "read_committed"})
    try:
        until = time.monotonic() + 40
        parts = [TopicPartition(TOPIC, p) for p in range(partitions)]
        while True:
            offsets = [part.offset for part in source.committed(parts, timeout=5)]
            if offsets == [count//partitions]*partitions:
                break
            if time.monotonic() > until:
                raise TimeoutError(offsets)
            time.sleep(1)
        if source.get_watermark_offsets(TopicPartition(RECHAZOS, 0), timeout=5)[1]:
            raise ValueError("Hay rechazos")
        sink.assign([TopicPartition(EVENTOS, p, 0) for p in range(PARTICIONES[EVENTOS])])
        seen = Counter()
        while True:
            msg = sink.poll(2)
            if msg is None:
                break
            if msg.error():
                raise RuntimeError(msg.error())
            event = json.loads(msg.value())
            seen[event["device"]["hostname"], int(event["tfg"]["record_number"])] += 1
        if seen != Counter((host, e["RecordNumber"]) for host, e in records(partitions, count)):
            raise ValueError(f"No coinciden los eventos leídos: {len(seen)}")
        print(json.dumps({"group": GROUP, "members": members, "committed": offsets, "unique": len(seen), "rejected": 0}))
    finally:
        source.close()
        sink.close()


if __name__ == "__main__":
    from confluent_kafka.admin import AdminClient
    mode, n, size, *extra = sys.argv[1:]
    if mode == "prepare":
        for attempt in range(25):
            try:
                with socket.create_connection(("redpanda", 29092), timeout=1):
                    break
            except OSError:
                time.sleep(1)
        else:
            raise TimeoutError("Redpanda no está listo")
    client = AdminClient({"bootstrap.servers": BROKER})
    if mode == "prepare":
        prepare(client, int(n), int(size))
    else:
        check(client.list_topics(timeout=15).topics, int(n))
        if mode == "ready":
            print(json.dumps(assigned(client, int(n), int(size))))
        if mode == "verify":
            verify(client, int(n), int(size), int(extra[0]))
