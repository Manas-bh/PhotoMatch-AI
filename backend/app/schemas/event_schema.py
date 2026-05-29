from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class EventCreate(BaseModel):
    event_name: str = Field(min_length=2, max_length=255)

    @field_validator("event_name")
    @classmethod
    def validate_event_name(cls, value: str) -> str:
        normalized = value.strip()
        if len(normalized) < 2:
            raise ValueError("Event name must be at least 2 characters")
        if len(normalized) > 255:
            raise ValueError("Event name must be 255 characters or fewer")
        return normalized


class EventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    event_id: UUID
    user_id: UUID
    event_name: str
    share_token: str
    created_at: datetime
    photo_count: int = 0
    face_count: int = 0
