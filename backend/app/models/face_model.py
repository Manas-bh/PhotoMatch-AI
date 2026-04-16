from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid4

from sqlalchemy import JSON, DateTime, ForeignKey, String, func
from sqlalchemy import Uuid as SQLAlchemyUUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..database import Base

if TYPE_CHECKING:
    from .photo_model import Photo
    from .person_model import Person


class Face(Base):
    __tablename__ = "faces"

    face_id: Mapped[UUID] = mapped_column(
        SQLAlchemyUUID, primary_key=True, default=uuid4
    )
    photo_id: Mapped[UUID] = mapped_column(
        SQLAlchemyUUID,
        ForeignKey("photos.photo_id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    person_id: Mapped[UUID | None] = mapped_column(
        SQLAlchemyUUID,
        ForeignKey("persons.person_id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    bbox: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    embedding_id: Mapped[str] = mapped_column(
        String(128), unique=True, index=True, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    photo: Mapped["Photo"] = relationship(back_populates="faces")
    person: Mapped["Person | None"] = relationship(back_populates="faces")
