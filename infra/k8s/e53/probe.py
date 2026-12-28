"""Sonda de E5.3c. Se ejecuta dentro del laboratorio, sin modificar el motor."""
import json
import time
from collections import Counter

PARTITIONS = 6
DATASET = "e53c"
RULE = "8fff8bcf-63f1-4a17-b574-9c7b4d0f842b"


def sequence(host, step, number):
    """Tres registros inventados de la prueba de continuidad de la v4."""
    path = r"C:\Windows\Temp\kit.exe"
    shell = r"C:\Windows\System32\cmd.exe"
    fields = (
        dict(EventID=11, Image=r"C:\Windows\Temp\python.exe", TargetFilename=path),
        dict(EventID=1, Image=path, ParentImage=shell),
        dict(EventID=23, Image=shell, TargetFilename=path),
    )[step - 1]
    return dict(Channel="Microsoft-Windows-Sysmon/Operational", Hostname=host, RecordNumber=number,
                TimeCreated=f"2026-01-01T00:0{step}:00.000Z", **fields)


def batches(samples):
    """Cada fase incluye todos los equipos. Un registro ordinario sigue al commit de entrada."""
    number = 0
    for step, rounds in ((1, 1), (2, 500), (None, 1), (3, 1)):
        batch = []
        for i in range(rounds):
            for host, sample in samples:
                number += 1
                event = (sequence(host, step, number) if step and i == 0 else
                         {**sample, "RecordNumber": number, "@timestamp": "2026-01-01T00:02:01.000Z"})
                batch.append((host, event))
        yield batch


def ensure(ok, detail):
    if not ok:
        raise ValueError(detail)


def send(producer, batch):
    from control import TOPIC
    from zlib import crc32
    ends = {}
    sent = Counter()

    def delivered(error, msg):
        if error:
            raise RuntimeError(error)
        p = msg.partition()
        ensure(p == crc32(msg.key()) % PARTITIONS, "Partición inesperada")
        sent[p] += 1
        ends[p] = max(ends.get(p, 0), msg.offset() + 1)

    for host, event in batch:
        producer.produce(TOPIC, json.dumps(event).encode(), key=host.encode(), callback=delivered,
                         headers={"dataset_id": DATASET, "line_no": str(event["RecordNumber"])})
    ensure(not producer.flush(10), "Quedan registros sin enviar")
    ensure(sent == Counter({p: len(batch) // PARTITIONS for p in range(PARTITIONS)}), sent)
    return [ends[p] for p in range(PARTITIONS)]


def positions(source, expected):
    from confluent_kafka import TopicPartition
    from control import TOPIC
    parts = [TopicPartition(TOPIC, p) for p in range(PARTITIONS)]
    deadline = time.monotonic() + 15
    while True:
        actual = [item.offset for item in source.committed(parts, timeout=5)]
        if actual == expected:
            return actual
        if time.monotonic() > deadline:
            raise TimeoutError((expected, actual))
        time.sleep(.2)


def messages(sink, sizes):
    """Leer hasta el final de todas las particiones, incluso las que están vacías."""
    from confluent_kafka import KafkaError, KafkaException, TopicPartition
    pending = {(topic, p) for topic, size in sizes.items() for p in range(size)}
    sink.assign([TopicPartition(topic, p, 0) for topic, p in pending])
    deadline = time.monotonic() + 15
    while pending:
        if time.monotonic() > deadline:
            raise TimeoutError(pending)
        msg = sink.poll(1)
        if msg is None:
            continue
        if msg.error():
            if msg.error().code() != KafkaError._PARTITION_EOF:
                raise KafkaException(msg.error())
            pending.discard((msg.topic(), msg.partition()))
        else:
            yield msg


def memory(sink, hosts, step):
    from control import MEMORY
    state = {}
    for msg in messages(sink, {MEMORY: PARTITIONS}):
        key = json.loads(msg.key())
        if key[0] == DATASET and key[2] == RULE:
            ensure(key[1] == hosts[msg.partition()], "Estado en otra partición")
            state[key[1]] = json.loads(msg.value())[1]
    ensure(state == dict.fromkeys(hosts, step), (step, state))
    return [state[h] for h in hosts]


def audit(sink, inputs, hosts):
    from detection.v4.servicio import ALERTAS, EVENTOS, PARTICIONES, RECHAZOS
    seen, sequences = Counter(), Counter()
    for msg in messages(sink, {t: PARTICIONES[t] for t in (EVENTOS, ALERTAS, RECHAZOS)}):
        ensure(msg.topic() != RECHAZOS, "Registro rechazado")
        value = json.loads(msg.value())
        host = value["device"]["hostname"]
        ensure(value["tfg"]["dataset_id"] == DATASET, "Origen inesperado")
        if msg.topic() == EVENTOS:
            seen[host, int(value["tfg"]["record_number"])] += 1
        elif value["rule_id"] == RULE:
            ensure(int(value["source_event"]["event_id"]) == 23, "Alerta fuera del cierre")
            sequences[host] += 1
    ensure(seen == Counter((h, e["RecordNumber"]) for h, e in inputs), "Faltan o se repiten eventos")
    ensure(sequences == Counter(hosts), f"Alertas de secuencia incorrectas: {sequences}")
    return {"unique": len(seen), "rejected": 0, "rule": RULE, "sequence_alerts": dict(sequences)}


def checkpoint(stage, **data):
    print(json.dumps({"stage": stage, **data}), flush=True)
    # El controlador toma las lecturas del HPA y de KEDA antes de autorizar la fase siguiente.
    if stage != "final" and input() != stage:
        raise RuntimeError("Sin confirmación del controlador")


def run():
    from confluent_kafka import Consumer, Producer, TopicPartition
    from confluent_kafka.admin import AdminClient
    from control import BROKER, GROUP, TOPIC, assigned, records
    common = {"bootstrap.servers": BROKER}
    admin = AdminClient(common)
    plain = Producer({**common, "enable.idempotence": True, "partitioner": "consistent"})
    tx = Producer({**common, "transactional.id": "e53c-input", "transaction.timeout.ms": 90000,
                   "partitioner": "consistent"})
    source = Consumer({**common, "group.id": GROUP, "enable.auto.commit": False, "isolation.level": "read_uncommitted"})
    sink = Consumer({**common, "group.id": "e53c-audit", "enable.auto.commit": False,
                     "isolation.level": "read_committed", "enable.partition.eof": True})
    samples = list(records(PARTITIONS, PARTITIONS))
    hosts = [h for h, _ in samples]
    first, burst, tail, last = batches(samples)
    try:
        tx.init_transactions(10)
        before = positions(source, send(plain, first))
        checkpoint("start", members=assigned(admin, PARTITIONS, 1), offsets=before, state=memory(sink, hosts, 1))
        tx.begin_transaction()
        try:
            send(tx, burst)
            # Redpanda incluye una posición de control por partición al iniciar la transacción.
            high = [source.get_watermark_offsets(TopicPartition(TOPIC, p), timeout=5)[1]
                    for p in range(PARTITIONS)]
            checkpoint("pending", pending=len(burst), high=high, committed=before)
            members = assigned(admin, PARTITIONS, 2)
            ensure(positions(source, before) == before, "Lectura anticipada")
            tx.commit_transaction(10)
        except Exception:
            tx.abort_transaction(10)
            raise
        # Un evento normal más por partición evita dejar como último offset una marca de control.
        middle = positions(source, send(plain, tail))
        checkpoint("shared", members=members, offsets=middle, state=memory(sink, hosts, 2))
        checkpoint("down", members=assigned(admin, PARTITIONS, 1))
        end = positions(source, send(plain, last))
        checkpoint("final", offsets=end, state=memory(sink, hosts, 3),
                   **audit(sink, first + burst + tail + last, hosts))
    finally:
        sink.close()
        source.close()


if __name__ == "__main__":
    run()
