FROM zenit-e53/detector:f48c890
USER root
RUN pip install --no-cache-dir --disable-pip-version-check clickhouse-connect==1.6.0 lz4==4.4.5 numpy==2.5.1 orjson==3.13.0 zstandard==0.26.0 && pip check
COPY eval/load/ eval/load/
COPY infra/ infra/
USER 1000
RUN python -c "from detection.v4 import guardar, correlacion; from eval.load import timeline, emit"
