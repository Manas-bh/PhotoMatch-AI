from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING
from uuid import UUID, uuid4

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy import Uuid as SQLAlchemyUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..database import Base

if TYPE_CHECKING:
    from .photo_model import Photo
    from .person_model import Person
    from .user_model import User


class Event(Base):
    __tablename__ = "events"

    event_id: Mapped[UUID] = mapped_column(
        SQLAlchemyUUID, primary_key=True, default=uuid4
    )
    user_id: Mapped[UUID] = mapped_column(
        SQLAlchemyUUID,
        ForeignKey("users.user_id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    event_name: Mapped[str] = mapped_column(String(255), nullable=False)
    share_token: Mapped[str] = mapped_column(
        String(64), unique=True, index=True, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    user: Mapped["User"] = relationship(back_populates="events")
    photos: Mapped[list["Photo"]] = relationship(
        back_populates="event",
        cascade="all, delete-orphan",
    )
    persons: Mapped[list["Person"]] = relationship(
        back_populates="event",
        cascade="all, delete-orphan",
    )
