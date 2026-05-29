FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY workers/requirements.txt /tmp/worker-requirements.txt
RUN pip install --no-cache-dir -r /tmp/worker-requirements.txt

COPY backend /app/backend
COPY workers /app/workers

RUN useradd --create-home --shell /bin/bash appuser && chown -R appuser:appuser /app

ENV PYTHONPATH=/app

USER appuser

CMD ["celery", "-A", "workers.celery_worker.celery_app", "worker", "--loglevel=INFO", "--concurrency=1"]
