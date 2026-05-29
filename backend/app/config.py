from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", case_sensitive=False
    )

    app_name: str = "FaceFind Backend"
    environment: Literal["development", "staging", "production"] = "development"
    log_level: str = "INFO"

    auth_disabled: bool = False
    jwt_secret_key: str = Field(min_length=16)
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24

    database_url: str = "postgresql+psycopg://facefind:facefind@postgres:5432/facefind"
    redis_url: str = "redis://redis:6379/0"

    qdrant_url: str = "http://qdrant:6333"
    qdrant_api_key: str | None = None
    qdrant_collection: str = "face_embeddings"
    qdrant_vector_size: int = 512
    vector_top_k: int = 200
    vector_match_threshold: float = 0.72
    person_match_threshold: float = 0.45
    person_match_strong_threshold: float = 0.55
    person_match_probe_k: int = 100
    person_match_min_votes: int = 1
    person_match_top_scores_per_person: int = 5
    person_match_min_score_floor: float = 0.3
    person_match_vote_norm: int = 8
    person_match_rank_best_weight: float = 0.5
    person_match_rank_top_avg_weight: float = 0.3
    person_match_rank_median_weight: float = 0.15
    person_match_rank_vote_weight: float = 0.05

    person_quality_min_bbox_score: float = 0.55
    person_quality_min_face_size_px: int = 48
    person_quality_min_face_area_ratio: float = 0.004
    person_quality_min_face_aspect_ratio: float = 0.45
    person_quality_max_face_aspect_ratio: float = 2.2

    person_reconcile_enabled: bool = True
    person_reconcile_min_faces: int = 1
    person_reconcile_samples_per_person: int = 6
    person_reconcile_merge_threshold: float = 0.55
    person_reconcile_max_persons: int = 300
    person_reconcile_max_pairs: int = 20000

    ai_service_url: str = "http://ai_service:8100"
    ai_timeout_seconds: int = 60

    storage_backend: Literal["local", "s3"] = "local"
    local_storage_path: str = "/data/uploads"
    s3_endpoint_url: str | None = None
    s3_bucket: str = "facefind-images"
    s3_access_key_id: str | None = None
    s3_secret_access_key: str | None = None
    s3_region: str = "auto"
    s3_public_base_url: str | None = None

    cors_allow_origins: list[str] = [
        "http://localhost",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
