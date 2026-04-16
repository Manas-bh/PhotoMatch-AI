from __future__ import annotations

import secrets
from uuid import UUID

from sqlalchemy.orm import Session

from ..models.event_model import Event


class EventService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create_event(self, user_id: UUID, event_name: str) -> Event:
        normalized_name = event_name.strip()
        if not normalized_name:
            raise ValueError("Event name cannot be blank")

        event = Event(
            user_id=user_id,
            event_name=normalized_name,
            share_token=secrets.token_urlsafe(18),
        )
        self.db.add(event)
        self.db.commit()
        self.db.refresh(event)
        return event

    def get_event(self, event_id: UUID) -> Event:
        event = self.db.get(Event, event_id)
        if event is None:
            raise LookupError("Event not found")
        return event

    def list_events(self, user_id: UUID) -> list[Event]:
        return (
            self.db.query(Event)
            .filter(Event.user_id == user_id)
            .order_by(Event.created_at.desc())
            .all()
        )
