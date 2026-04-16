from __future__ import annotations

from uuid import UUID

import numpy as np
from sqlalchemy import distinct, select
from sqlalchemy.orm import Session

from ..config import settings
from ..models.face_model import Face
from ..models.photo_model import Photo
from .vector_service import VectorService


class SearchService:
    def __init__(
        self, db: Session, vector_service: VectorService | None = None
    ) -> None:
        self.db = db
        self.vector_service = vector_service or VectorService()

    def _extract_face_ids(self, matches: list[dict]) -> set[UUID]:
        face_ids: set[UUID] = set()
        for match in matches:
            score = float(match.get("score", 0.0))
            if score < settings.vector_match_threshold:
                continue
            payload = match.get("payload", {})
            raw_face_id = payload.get("face_id")
            if raw_face_id is None:
                continue
            try:
                face_ids.add(UUID(str(raw_face_id)))
            except (TypeError, ValueError):
                continue
        return face_ids

    def _photo_ids_from_face_ids(self, face_ids: set[UUID]) -> set[UUID]:
        if not face_ids:
            return set()

        rows = (
            self.db.execute(select(Face.photo_id).where(Face.face_id.in_(face_ids)))
            .scalars()
            .all()
        )
        return set(rows)

    def _load_photos(self, photo_ids: set[UUID]) -> list[Photo]:
        if not photo_ids:
            return []
        return (
            self.db.execute(
                select(Photo)
                .where(Photo.photo_id.in_(photo_ids))
                .order_by(Photo.created_at.desc())
            )
            .scalars()
            .all()
        )

    def search_face(
        self, embedding: np.ndarray, *, event_id: UUID | None = None
    ) -> list[Photo]:
        event_filter = str(event_id) if event_id is not None else None
        matches = self.vector_service.search_similar(
            vector=embedding.astype(float).tolist(),
            limit=settings.vector_top_k,
            event_id=event_filter,
        )
        face_ids = self._extract_face_ids(matches)
        photo_ids = self._photo_ids_from_face_ids(face_ids)
        return self._load_photos(photo_ids)

    def search_two_faces(
        self,
        embedding1: np.ndarray,
        embedding2: np.ndarray,
        *,
        event_id: UUID | None = None,
    ) -> list[Photo]:
        event_filter = str(event_id) if event_id is not None else None
        matches_1 = self.vector_service.search_similar(
            vector=embedding1.astype(float).tolist(),
            limit=settings.vector_top_k,
            event_id=event_filter,
        )
        matches_2 = self.vector_service.search_similar(
            vector=embedding2.astype(float).tolist(),
            limit=settings.vector_top_k,
            event_id=event_filter,
        )

        photo_ids_1 = self._photo_ids_from_face_ids(self._extract_face_ids(matches_1))
        photo_ids_2 = self._photo_ids_from_face_ids(self._extract_face_ids(matches_2))

        return self._load_photos(photo_ids_1.intersection(photo_ids_2))

    def get_unique_faces(
        self, event_id: UUID, distance_threshold: float = 0.4
    ) -> list[Face]:
        faces = (
            self.db.query(Face)
            .join(Photo)
            .filter(Photo.event_id == event_id)
            .order_by(Face.created_at.asc())
            .all()
        )
        if not faces:
            return []

        assigned_unique: list[Face] = []
        seen_person_ids: set[UUID] = set()
        unassigned_faces: list[Face] = []
        for face in faces:
            if face.person_id is None:
                unassigned_faces.append(face)
                continue
            if face.person_id in seen_person_ids:
                continue
            seen_person_ids.add(face.person_id)
            assigned_unique.append(face)

        if not unassigned_faces:
            return assigned_unique

        point_ids = [face.embedding_id for face in unassigned_faces]
        records = self.vector_service.get_vectors(point_ids)
        vector_map = {
            str(record.id): record.vector for record in records if record.vector
        }

        unique_faces: list[Face] = []
        cluster_centers: list[np.ndarray] = []

        for face in unassigned_faces:
            vec = vector_map.get(face.embedding_id)
            if not vec:
                continue

            u = np.array(vec, dtype=float)
            norm_u = np.linalg.norm(u)
            if norm_u == 0:
                continue

            is_unique = True
            for center in cluster_centers:
                norm_c = np.linalg.norm(center)
                if norm_c == 0:
                    continue
                cos_sim = np.dot(u, center) / (norm_u * norm_c)
                if (1.0 - cos_sim) < distance_threshold:
                    is_unique = False
                    break

            if is_unique:
                cluster_centers.append(u)
                unique_faces.append(face)

        return assigned_unique + unique_faces

    def get_photos_for_person(
        self,
        *,
        event_id: UUID,
        person_id: UUID,
        within_photo_ids: set[UUID] | None = None,
    ) -> list[Photo]:
        if within_photo_ids is not None and not within_photo_ids:
            return []

        conditions = [Face.person_id == person_id, Photo.event_id == event_id]
        if within_photo_ids is not None:
            conditions.append(Face.photo_id.in_(within_photo_ids))

        photo_ids = (
            self.db.execute(
                select(distinct(Face.photo_id))
                .join(Photo, Photo.photo_id == Face.photo_id)
                .where(*conditions)
            )
            .scalars()
            .all()
        )
        return self._load_photos(set(photo_ids))
