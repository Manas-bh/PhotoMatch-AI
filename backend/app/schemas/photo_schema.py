from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class PhotoRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    photo_id: UUID
    event_id: UUID
    image_url: str
    thumbnail_url: str | None
    created_at: datetime


class UploadResponse(BaseModel):
    uploaded: list[PhotoRead]
    queued_jobs: int


class PhotoSearchResponse(BaseModel):
    photos: list[PhotoRead]


class SharedPeoplePhotoSearchRequest(BaseModel):
    primary_person_id: UUID
    secondary_person_id: UUID
