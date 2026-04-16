from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class BoundingBox(BaseModel):
    x1: int = Field(ge=0)
    y1: int = Field(ge=0)
    x2: int = Field(ge=0)
    y2: int = Field(ge=0)
    score: float = Field(ge=0.0, le=1.0)


class FaceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    face_id: UUID
    photo_id: UUID
    person_id: UUID | None = None
    bbox: BoundingBox
    embedding_id: str
    created_at: datetime
