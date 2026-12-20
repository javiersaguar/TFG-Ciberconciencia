"""Adaptador local de detect_job para un lote sellado con un lector por partición."""
import sys

from confluent_kafka import Consumer, TopicPartition
from pipeline.jobs import detect_job


def main():
    partition = int(sys.argv.pop(1))

    class FixedReader(Consumer):
        def subscribe(self, topics):
            topic, = topics
            self.assign([TopicPartition(topic, partition, 0)])

    # Solo en este subproceso. No se modifica la implementación compartida.
    detect_job.Consumer = FixedReader
    detect_job.main()


if __name__ == "__main__":
    main()
