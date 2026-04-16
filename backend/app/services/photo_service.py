from __future__ import annotations

from uuid import UUID

from sqlalchemy.orm import Session

from ..models.photo_model import Photo


class PhotoService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create_photo(self, event_id: UUID, url: str) -> Photo:
        photo = Photo(event_id=event_id, image_url=url, thumbnail_url=None)
        self.db.add(photo)
        return photo

    def get_photo(self, photo_id: UUID) -> Photo:
        photo = self.db.get(Photo, photo_id)
        if photo is None:
            raise LookupError("Photo not found")
        return photo

    def list_photos(self, event_id: UUID) -> list[Photo]:
        return (
            self.db.query(Photo)
            .filter(Photo.event_id == event_id)
            .order_by(Photo.created_at.desc())
            .all()
        )
