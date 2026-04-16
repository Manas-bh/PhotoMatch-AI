from __future__ import annotations

import logging
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models.face_model import Face
from ..models.person_model import Person
from ..models.photo_model import Photo
from .vector_service import VectorService

logger = logging.getLogger(__name__)


class PersonService:
    def __init__(
        self, db: Session, vector_service: VectorService | None = None
    ) -> None:
        self.db = db
        self.vector_service = vector_service

    def _get_vector_service(self) -> VectorService:
        if self.vector_service is None:
            self.vector_service = VectorService()
        return self.vector_service

    def list_event_persons(self, event_id: UUID) -> list[dict]:
        persons = (
            self.db.query(Person)
            .filter(Person.event_id == event_id)
            .order_by(Person.created_at.asc())
            .all()
        )
        if not persons:
            return []

        person_ids = [person.person_id for person in persons]
        counts = dict(
            self.db.execute(
                select(Face.person_id, func.count(Face.face_id))
                .where(Face.person_id.in_(person_ids))
                .group_by(Face.person_id)
            ).all()
        )

        sample_face_rows = self.db.execute(
            select(Face)
            .where(Face.person_id.in_(person_ids))
            .order_by(Face.created_at.asc())
        ).scalars()

        sample_faces: dict[UUID, Face] = {}
        for face in sample_face_rows:
            if face.person_id is None:
                continue
            if face.person_id in sample_faces:
                continue
            sample_faces[face.person_id] = face

        return [
            {
                "person": person,
                "face_count": int(counts.get(person.person_id, 0)),
                "sample_face": sample_faces.get(person.person_id),
            }
            for person in persons
        ]

    def list_persons_in_photos(
        self,
        *,
        event_id: UUID,
        photo_ids: list[UUID],
    ) -> list[dict]:
        scoped_photo_ids = list(dict.fromkeys(photo_ids))
        if not scoped_photo_ids:
            return []

        person_rows = self.db.execute(
            select(
                Person.person_id,
                func.count(func.distinct(Face.photo_id)).label("photos_with_person"),
            )
            .join(Face, Face.person_id == Person.person_id)
            .join(Photo, Photo.photo_id == Face.photo_id)
            .where(
                Person.event_id == event_id,
                Photo.event_id == event_id,
                Face.photo_id.in_(scoped_photo_ids),
            )
            .group_by(Person.person_id)
            .order_by(
                func.count(func.distinct(Face.photo_id)).desc(),
                Person.created_at.asc(),
            )
        ).all()
        if not person_rows:
            return []

        person_ids = [row.person_id for row in person_rows]

        persons = (
            self.db.query(Person)
            .filter(Person.person_id.in_(person_ids))
            .order_by(Person.created_at.asc())
            .all()
        )
        person_map = {person.person_id: person for person in persons}

        counts = dict(
            self.db.execute(
                select(Face.person_id, func.count(Face.face_id))
                .where(Face.person_id.in_(person_ids))
                .group_by(Face.person_id)
            ).all()
        )

        sample_face_rows = self.db.execute(
            select(Face)
            .where(
                Face.person_id.in_(person_ids),
                Face.photo_id.in_(scoped_photo_ids),
            )
            .order_by(Face.created_at.asc())
        ).scalars()

        sample_faces: dict[UUID, Face] = {}
        for face in sample_face_rows:
            if face.person_id is None:
                continue
            if face.person_id in sample_faces:
                continue
            sample_faces[face.person_id] = face

        rows: list[dict] = []
        for row in person_rows:
            person = person_map.get(row.person_id)
            if person is None:
                continue
            rows.append(
                {
                    "person": person,
                    "face_count": int(counts.get(person.person_id, 0)),
                    "sample_face": sample_faces.get(person.person_id),
                    "photos_with_person": int(row.photos_with_person),
                }
            )

        return rows

    def update_label(
        self, *, event_id: UUID, person_id: UUID, label: str | None
    ) -> Person:
        person = self.db.get(Person, person_id)
        if person is None or person.event_id != event_id:
            raise LookupError("Person not found")

        normalized = (label or "").strip() or None
        person.label = normalized
        self.db.commit()
        self.db.refresh(person)
        return person

    def merge_persons(
        self, *, event_id: UUID, source_person_id: UUID, target_person_id: UUID
    ) -> Person:
        if source_person_id == target_person_id:
            raise ValueError("Source and target persons must be different")

        source_person = self.db.get(Person, source_person_id)
        target_person = self.db.get(Person, target_person_id)
        if source_person is None or target_person is None:
            raise LookupError("Person not found")
        if source_person.event_id != event_id or target_person.event_id != event_id:
            raise LookupError("Person not found")

        source_embedding_ids = (
            self.db.execute(
                select(Face.embedding_id).where(Face.person_id == source_person_id)
            )
            .scalars()
            .all()
        )

        self.db.query(Face).filter(Face.person_id == source_person_id).update(
            {Face.person_id: target_person_id}, synchronize_session=False
        )
        self.db.delete(source_person)
        self.db.commit()
        self.db.refresh(target_person)

        if source_embedding_ids:
            try:
                self._get_vector_service().set_person_for_embeddings(
                    source_embedding_ids,
                    str(target_person_id),
                )
            except Exception as exc:
                logger.warning(
                    "Failed to refresh vector payloads while merging %s -> %s: %s",
                    source_person_id,
                    target_person_id,
                    exc,
                )

        return target_person
