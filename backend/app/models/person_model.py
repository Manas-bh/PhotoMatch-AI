from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy import Uuid as SQLAlchemyUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..database import Base

if TYPE_CHECKING:
    from .event_model import Event
    from .face_model import Face


class Person(Base):
    __tablename__ = "persons"

    person_id: Mapped[UUID] = mapped_column(
        SQLAlchemyUUID, primary_key=True, default=uuid4
    )
    event_id: Mapped[UUID] = mapped_column(
        SQLAlchemyUUID,
        ForeignKey("events.event_id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    label: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    event: Mapped["Event"] = relationship(back_populates="persons")
    faces: Mapped[list["Face"]] = relationship(back_populates="person")