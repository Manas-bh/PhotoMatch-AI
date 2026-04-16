from __future__ import annotations

from celery import Celery

from .config import settings

celery_app = Celery("facefind", broker=settings.redis_url, backend=settings.redis_url)
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    task_track_started=True,
)
