FROM python:3.14.4-slim@sha256:2ca02f32b4d9d893863367ce07ec1972819f476dd38d8612f2a9cb6a41cbb727
WORKDIR /app
ENV PYTHONHASHSEED=0 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 TZ=UTC
COPY requirements.txt .
RUN pip install --disable-pip-version-check --no-cache-dir -r requirements.txt && pip check
COPY pipeline/ pipeline/
COPY detection/ detection/
COPY data/ data/
USER 1000
RUN python -c "from detection.v4.servicio import Motor,CARPETAS,ENTRADA,GRUPO,MEMORIA; assert (ENTRADA,GRUPO,MEMORIA)==('raw.host.windows','zenit-v4','det.memory.v4'); assert len(Motor(CARPETAS).reglas)==2871"
ENTRYPOINT ["python", "-m"]
