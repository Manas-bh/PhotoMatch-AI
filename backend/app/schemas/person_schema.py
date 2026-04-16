from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from .face_schema import FaceRead


class PersonRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    person_id: UUID
    event_id: UUID
    label: str | None = None
    face_count: int = Field(ge=0)
    sample_face: FaceRead | None = None
    created_at: datetime


class PersonInPhotosRead(PersonRead):
    photos_with_person: int = Field(ge=1)


class PersonInPhotosRequest(BaseModel):
    photo_ids: list[UUID] = Field(default_factory=list)


class PersonLabelUpdate(BaseModel):
    label: str | None = Field(default=None, max_length=255)


class PersonMergeRequest(BaseModel):
    source_person_id: UUID
    target_person_id: UUID
