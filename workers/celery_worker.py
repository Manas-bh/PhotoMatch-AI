from __future__ import annotations

from collections import defaultdict
from io import BytesIO
import logging
import statistics
from uuid import UUID, uuid5

import numpy as np
import requests
from celery import Celery
from PIL import Image
from sqlalchemy import func, select

from backend.app.config import settings
from backend.app.database import SessionLocal, ensure_person_identity_schema
from backend.app.models.face_model import Face
from backend.app.models.person_model import Person
from backend.app.models.photo_model import Photo
from backend.app.services.vector_service import VectorService
from backend.app.utils.storage import StorageService

logger = logging.getLogger(__name__)

celery_app = Celery(
    "facefind-worker", broker=settings.redis_url, backend=settings.redis_url
)
celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    task_track_started=True,
    broker_connection_retry_on_startup=True,
)


class RetryableIndexingError(Exception):
    pass


def _normalize_vector(
    vector: list[float] | dict[str, list[float]] | np.ndarray | None,
) -> np.ndarray | None:
    if vector is None:
        return None

    if isinstance(vector, dict):
        first_key = next(iter(vector.keys()), None)
        if first_key is None:
            return None
        vector = vector[first_key]

    arr = np.array(vector, dtype=float)
    norm = float(np.linalg.norm(arr))
    if norm == 0:
        return None
    return arr / norm


def _cosine_similarity(vec_a: np.ndarray, vec_b: np.ndarray) -> float:
    return float(np.dot(vec_a, vec_b))


def _image_dimensions(image_bytes: bytes) -> tuple[int, int]:
    try:
        with Image.open(BytesIO(image_bytes)) as image:
            width, height = image.size
    except Exception:
        return (1, 1)

    return (max(1, int(width)), max(1, int(height)))


def _is_face_quality_sufficient(
    *, bbox: dict[str, int | float], image_width: int, image_height: int
) -> bool:
    try:
        x1 = int(float(bbox.get("x1", 0)))
        y1 = int(float(bbox.get("y1", 0)))
        x2 = int(float(bbox.get("x2", 0)))
        y2 = int(float(bbox.get("y2", 0)))
        score = float(bbox.get("score", 0.0))
    except (TypeError, ValueError):
        return False

    if score < settings.person_quality_min_bbox_score:
        return False

    face_width = max(0, x2 - x1)
    face_height = max(0, y2 - y1)
    if min(face_width, face_height) < settings.person_quality_min_face_size_px:
        return False

    image_area = max(1, image_width * image_height)
    face_area_ratio = (face_width * face_height) / image_area
    if face_area_ratio < settings.person_quality_min_face_area_ratio:
        return False

    aspect_ratio = face_width / max(1, face_height)
    if aspect_ratio < settings.person_quality_min_face_aspect_ratio:
        return False
    if aspect_ratio > settings.person_quality_max_face_aspect_ratio:
        return False

    return True


def _merge_person_into_target(
    *,
    db,
    source_person_id: UUID,
    target_person_id: UUID,
    pending_vector_person_updates: dict[str, str],
) -> int:
    if source_person_id == target_person_id:
        return 0

    source_person = db.get(Person, source_person_id)
    target_person = db.get(Person, target_person_id)
    if source_person is None or target_person is None:
        return 0
    if source_person.event_id != target_person.event_id:
        return 0

    source_faces = db.query(Face).filter(Face.person_id == source_person_id).all()
    embedding_ids = [face.embedding_id for face in source_faces]

    for face in source_faces:
        face.person_id = target_person_id

    db.delete(source_person)
    db.flush()

    target_person_id_value = str(target_person_id)
    for embedding_id in embedding_ids:
        pending_vector_person_updates[embedding_id] = target_person_id_value
    return len(embedding_ids)


def _reconcile_event_persons(
    *,
    db,
    vector_service: VectorService,
    event_id: UUID,
    pending_vector_person_updates: dict[str, str],
) -> dict[str, int]:
    stats = {
        "candidates": 0,
        "pairs_evaluated": 0,
        "pairs_above_threshold": 0,
        "merges_applied": 0,
        "faces_reassigned": 0,
    }
    if not settings.person_reconcile_enabled:
        return stats

    min_faces = max(1, settings.person_reconcile_min_faces)
    person_rows = db.execute(
        select(Person.person_id, func.count(Face.face_id).label("face_count"))
        .join(Face, Face.person_id == Person.person_id)
        .where(Person.event_id == event_id)
        .group_by(Person.person_id)
        .having(func.count(Face.face_id) >= min_faces)
        .order_by(func.count(Face.face_id).desc())
        .limit(max(2, settings.person_reconcile_max_persons))
    ).all()

    if len(person_rows) < 2:
        return stats

    person_face_counts: dict[UUID, int] = {
        row.person_id: int(row.face_count) for row in person_rows
    }
    person_ids = list(person_face_counts.keys())
    stats["candidates"] = len(person_ids)

    samples_per_person = max(1, settings.person_reconcile_samples_per_person)
    person_centroids: dict[UUID, np.ndarray] = {}
    for person_id in person_ids:
        embedding_ids = (
            db.execute(
                select(Face.embedding_id)
                .where(Face.person_id == person_id)
                .order_by(Face.created_at.desc())
                .limit(samples_per_person)
            )
            .scalars()
            .all()
        )
        if not embedding_ids:
            continue

        records = vector_service.get_vectors(embedding_ids)
        vectors: list[np.ndarray] = []
        for record in records:
            normalized = _normalize_vector(record.vector)
            if normalized is not None:
                vectors.append(normalized)

        if not vectors:
            continue

        centroid = _normalize_vector(np.mean(np.stack(vectors, axis=0), axis=0))
        if centroid is not None:
            person_centroids[person_id] = centroid

    centroid_person_ids = list(person_centroids.keys())
    if len(centroid_person_ids) < 2:
        return stats

    threshold = settings.person_reconcile_merge_threshold
    candidate_pairs: list[tuple[float, UUID, UUID]] = []
    for left_index, left_person in enumerate(centroid_person_ids):
        for right_person in centroid_person_ids[left_index + 1 :]:
            stats["pairs_evaluated"] += 1
            similarity = _cosine_similarity(
                person_centroids[left_person], person_centroids[right_person]
            )
            if similarity >= threshold:
                candidate_pairs.append((similarity, left_person, right_person))

    candidate_pairs.sort(key=lambda item: item[0], reverse=True)
    max_pairs = max(1, settings.person_reconcile_max_pairs)
    candidate_pairs = candidate_pairs[:max_pairs]
    stats["pairs_above_threshold"] = len(candidate_pairs)

    if not candidate_pairs:
        return stats

    parent: dict[UUID, UUID] = {
        person_id: person_id for person_id in centroid_person_ids
    }

    def find(person_id: UUID) -> UUID:
        root = person_id
        while parent[root] != root:
            root = parent[root]
        while parent[person_id] != person_id:
            next_person = parent[person_id]
            parent[person_id] = root
            person_id = next_person
        return root

    for _, left_person, right_person in candidate_pairs:
        left_root = find(left_person)
        right_root = find(right_person)
        if left_root == right_root:
            continue

        left_count = person_face_counts.get(left_root, 0)
        right_count = person_face_counts.get(right_root, 0)
        if left_count >= right_count:
            target_person = left_root
            source_person = right_root
        else:
            target_person = right_root
            source_person = left_root

        moved_faces = _merge_person_into_target(
            db=db,
            source_person_id=source_person,
            target_person_id=target_person,
            pending_vector_person_updates=pending_vector_person_updates,
        )
        if moved_faces <= 0:
            continue

        parent[source_person] = target_person
        person_face_counts[target_person] = person_face_counts.get(
            target_person, 0
        ) + person_face_counts.get(source_person, 0)
        person_face_counts[source_person] = 0
        stats["merges_applied"] += 1
        stats["faces_reassigned"] += moved_faces

    return stats


def _resolve_person_id_for_embedding(
    *,
    db,
    vector_service: VectorService,
    event_id: UUID,
    embedding_vector: list[float],
) -> UUID:
    normalized_query = _normalize_vector(embedding_vector)
    if normalized_query is None:
        person = Person(event_id=event_id)
        db.add(person)
        db.flush()
        return person.person_id

    matches = vector_service.search_similar(
        vector=embedding_vector,
        limit=settings.person_match_probe_k,
        event_id=str(event_id),
        include_vectors=True,
    )

    person_scores: dict[UUID, list[float]] = {}
    person_vectors: dict[UUID, list[np.ndarray]] = defaultdict(list)
    for match in matches:
        payload = match.get("payload", {})
        if str(payload.get("event_id")) != str(event_id):
            continue
        raw_person_id = payload.get("person_id")
        if raw_person_id is None:
            continue
        try:
            person_id = UUID(str(raw_person_id))
        except (TypeError, ValueError):
            continue

        score = float(match.get("score", 0.0))
        if score < settings.person_match_min_score_floor:
            continue

        match_vector = match.get("vector")
        normalized_match = _normalize_vector(match_vector)
        if normalized_match is None:
            continue

        person_scores.setdefault(person_id, []).append(score)
        person_vectors[person_id].append(normalized_match)

    selected_person_id: UUID | None = None
    selected_best_score = float("-inf")
    selected_rank_score = float("-inf")
    selected_votes = 0

    top_n = max(1, settings.person_match_top_scores_per_person)
    for person_id, scores in person_scores.items():
        if not scores:
            continue

        vectors = person_vectors.get(person_id)
        if not vectors:
            continue

        ordered = sorted(scores, reverse=True)
        top_scores = ordered[:top_n]
        best_score = top_scores[0]
        avg_top_score = sum(top_scores) / len(top_scores)
        median_score = statistics.median(top_scores)
        votes = len(scores)

        centroid = _normalize_vector(np.mean(np.stack(vectors, axis=0), axis=0))
        centroid_similarity = (
            _cosine_similarity(normalized_query, centroid)
            if centroid is not None
            else 0.0
        )
        vote_norm = max(1, settings.person_match_vote_norm)
        vote_score = min(votes, vote_norm) / vote_norm

        rank_score = (
            best_score * settings.person_match_rank_best_weight
            + avg_top_score * settings.person_match_rank_top_avg_weight
            + median_score * settings.person_match_rank_median_weight
            + vote_score * settings.person_match_rank_vote_weight
        )
        rank_score = (rank_score + centroid_similarity) / 2.0

        is_better = (rank_score > selected_rank_score) or (
            rank_score == selected_rank_score and best_score > selected_best_score
        )
        if is_better:
            selected_person_id = person_id
            selected_rank_score = rank_score
            selected_best_score = best_score
            selected_votes = votes

    if selected_person_id is not None:
        existing_person = db.get(Person, selected_person_id)
        is_strong_match = selected_best_score >= settings.person_match_strong_threshold
        is_consensus_match = (
            selected_best_score >= settings.person_match_threshold
            and selected_votes >= settings.person_match_min_votes
        )
        if (
            existing_person is not None
            and existing_person.event_id == event_id
            and (is_strong_match or is_consensus_match)
        ):
            return selected_person_id

    person = Person(event_id=event_id)
    db.add(person)
    db.flush()
    return person.person_id


def _embedding_id_for_result(
    photo_id: UUID, bbox: dict[str, int | float], index: int
) -> str:
    return str(
        uuid5(
            photo_id,
            ":".join(
                [
                    str(index),
                    str(bbox.get("x1")),
                    str(bbox.get("y1")),
                    str(bbox.get("x2")),
                    str(bbox.get("y2")),
                ]
            ),
        )
    )


def _load_ai_results(photo_id: UUID, image_bytes: bytes) -> list[dict]:
    try:
        response = requests.post(
            f"{settings.ai_service_url}/process-image",
            files={"file": (f"{photo_id}.jpg", image_bytes, "image/jpeg")},
            timeout=max(settings.ai_timeout_seconds * 2, 120),
        )
    except requests.RequestException as exc:
        raise RetryableIndexingError("AI service request failed") from exc

    if response.status_code >= 500:
        raise RetryableIndexingError(
            f"AI service returned {response.status_code} for photo {photo_id}"
        )

    response.raise_for_status()
    return sorted(
        response.json().get("results", []),
        key=lambda item: (
            item.get("bbox", {}).get("y1", 0),
            item.get("bbox", {}).get("x1", 0),
            item.get("bbox", {}).get("y2", 0),
            item.get("bbox", {}).get("x2", 0),
        ),
    )


@celery_app.task(
    name="workers.process_photo",
    bind=True,
    autoretry_for=(RetryableIndexingError,),
    retry_backoff=True,
    retry_backoff_max=120,
    retry_jitter=True,
    retry_kwargs={"max_retries": 8},
)
def process_photo(self, photo_id: UUID | str) -> dict[str, int | str]:
    ensure_person_identity_schema()
    db = SessionLocal()
    vector_service: VectorService | None = None
    inserted_embedding_ids: list[str] = []
    pending_vector_person_updates: dict[str, str] = {}
    try:
        parsed_photo_id = UUID(str(photo_id))
        photo = db.get(Photo, parsed_photo_id)
        if photo is None:
            return {"photo_id": str(photo_id), "faces_indexed": 0, "status": "missing"}

        storage = StorageService()
        vector_service = VectorService()

        try:
            image_bytes = storage.download_bytes(photo.image_url)
        except FileNotFoundError:
            return {
                "photo_id": str(photo.photo_id),
                "faces_indexed": 0,
                "status": "image_missing",
            }

        image_width, image_height = _image_dimensions(image_bytes)
        results = _load_ai_results(photo.photo_id, image_bytes)
        existing_faces = (
            db.query(Face)
            .filter(Face.photo_id == photo.photo_id)
            .order_by(Face.created_at.asc())
            .all()
        )
        stale_embedding_ids = [face.embedding_id for face in existing_faces]

        for face in existing_faces:
            db.delete(face)
        db.flush()

        indexed_count = 0
        new_embedding_ids: list[str] = []
        skipped_low_quality = 0
        for index, result in enumerate(results):
            bbox = result.get("bbox")
            embedding = result.get("embedding")
            if bbox is None or embedding is None:
                continue

            if not _is_face_quality_sufficient(
                bbox=bbox,
                image_width=image_width,
                image_height=image_height,
            ):
                skipped_low_quality += 1
                continue

            embedding_vector = [float(value) for value in embedding]
            person_id = _resolve_person_id_for_embedding(
                db=db,
                vector_service=vector_service,
                event_id=photo.event_id,
                embedding_vector=embedding_vector,
            )

            embedding_id = _embedding_id_for_result(photo.photo_id, bbox, index)
            face = Face(
                photo_id=photo.photo_id,
                person_id=person_id,
                bbox=bbox,
                embedding_id=embedding_id,
            )
            db.add(face)
            db.flush()

            vector_service.insert_embedding(
                vector=embedding_vector,
                payload={
                    "face_id": str(face.face_id),
                    "photo_id": str(photo.photo_id),
                    "event_id": str(photo.event_id),
                    "person_id": str(person_id),
                    "embedding_id": embedding_id,
                },
            )
            inserted_embedding_ids.append(embedding_id)
            pending_vector_person_updates[embedding_id] = str(person_id)
            new_embedding_ids.append(embedding_id)
            indexed_count += 1

        reconcile_stats = _reconcile_event_persons(
            db=db,
            vector_service=vector_service,
            event_id=photo.event_id,
            pending_vector_person_updates=pending_vector_person_updates,
        )

        db.commit()

        if pending_vector_person_updates:
            grouped_updates: dict[str, list[str]] = defaultdict(list)
            for embedding_id, person_id_value in pending_vector_person_updates.items():
                grouped_updates[person_id_value].append(embedding_id)

            for person_id_value, embedding_ids in grouped_updates.items():
                try:
                    vector_service.set_person_for_embeddings(
                        embedding_ids, person_id_value
                    )
                except Exception as exc:
                    logger.warning(
                        "Failed to refresh person payloads for event %s person %s: %s",
                        photo.event_id,
                        person_id_value,
                        exc,
                    )

        stale_to_delete = [
            embedding_id
            for embedding_id in stale_embedding_ids
            if embedding_id not in new_embedding_ids
        ]
        if stale_to_delete:
            try:
                vector_service.delete_embeddings(stale_to_delete)
            except Exception as exc:
                logger.warning(
                    "Failed to delete stale vectors for photo %s: %s",
                    photo.photo_id,
                    exc,
                )

        if skipped_low_quality:
            logger.info(
                "Skipped %s low-quality faces for photo %s",
                skipped_low_quality,
                photo.photo_id,
            )

        if reconcile_stats["merges_applied"]:
            logger.info(
                "Reconciled event %s: merges=%s faces_reassigned=%s",
                photo.event_id,
                reconcile_stats["merges_applied"],
                reconcile_stats["faces_reassigned"],
            )

        return {
            "photo_id": str(photo.photo_id),
            "faces_indexed": indexed_count,
            "status": "indexed",
        }
    except Exception:
        if vector_service is not None and inserted_embedding_ids:
            try:
                vector_service.delete_embeddings(inserted_embedding_ids)
            except Exception as exc:
                logger.warning(
                    "Failed to roll back vectors for photo %s: %s",
                    photo_id,
                    exc,
                )
        db.rollback()
        raise
    finally:
        db.close()
