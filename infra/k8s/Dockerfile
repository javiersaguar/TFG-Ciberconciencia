FROM tfg/dagster:1.13.30
USER root
RUN pip install --no-cache-dir confluent-kafka==2.15.0 pySigma==1.4.0 fastapi==0.140.12 uvicorn==0.51.0 numpy==2.5.1 scipy==1.18.0 && pip check
ENV PYTHONHASHSEED=0 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 TZ=UTC
WORKDIR /app
COPY data/e5/sigma/ data/sigma/
COPY data/e5/apt29.zip /inputs/apt29.zip
COPY api/ api/
COPY cti/ cti/
COPY graph/ graph/
COPY orchestration/ orchestration/
COPY scoring/ scoring/
COPY demo/*.py demo/
COPY pipeline/ pipeline/
COPY detection/ detection/
COPY eval/portal/ eval/portal/
COPY infra/clickhouse/init/ infra/clickhouse/init/
COPY infra/clickhouse/views/v_red_lateral.sql infra/clickhouse/views/
RUN mkdir -p data/graph && chown -R 1000:1000 data/graph && python -c "from api.main import app; from orchestration import definitions; from demo import detect_partition"
USER 1000
ENTRYPOINT ["python", "-m"]
CMD ["uvicorn", "api.main:app", "--host", "0.0.0.0"]
