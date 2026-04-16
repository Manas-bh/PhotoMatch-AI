from __future__ import annotations

import argparse
import json
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path
from uuid import UUID

from sqlalchemy import select

from backend.app.database import SessionLocal, ensure_person_identity_schema
from backend.app.models.event_model import Event
from backend.app.models.face_model import Face
from backend.app.models.person_model import Person
from backend.app.models.photo_model import Photo


def _parse_event_ids(raw_event_ids: list[str]) -> list[UUID]:
    parsed: list[UUID] = []
    for raw in raw_event_ids:
        chunks = [part.strip() for part in raw.split(",") if part.strip()]
        for chunk in chunks:
            parsed.append(UUID(chunk))

    if not parsed:
        raise ValueError("At least one valid --event-id must be provided")

    deduped = list(dict.fromkeys(parsed))
    return deduped


def _normalize_label(label: str | None) -> str | None:
    if label is None:
        return None
    normalized = label.strip()
    return normalized or None


def _label_for_face(
    *,
    person_id: UUID | None,
    person_label: str | None,
    face_id: UUID,
    only_labeled_persons: bool,
    use_person_id_labels: bool,
) -> tuple[str | None, str]:
    if person_id is None:
        if only_labeled_persons:
            return (None, "skipped-unassigned")
        return (f"unassigned_{str(face_id)[:8]}", "unassigned-placeholder")

    normalized_person_label = _normalize_label(person_label)
    if normalized_person_label is not None and not use_person_id_labels:
        return (normalized_person_label, "person-label")

    if only_labeled_persons:
        return (None, "skipped-unlabeled-person")

    return (f"cluster_{str(person_id)[:8]}", "cluster-placeholder")


def run_export(args: argparse.Namespace) -> dict:
    event_ids = _parse_event_ids(args.event_id)
    ensure_person_identity_schema()

    session = SessionLocal()
    try:
        event_rows = session.execute(
            select(Event.event_id, Event.event_name).where(
                Event.event_id.in_(event_ids)
            )
        ).all()
        event_name_by_id = {row.event_id: row.event_name for row in event_rows}

        missing_events = [
            str(event_id) for event_id in event_ids if event_id not in event_name_by_id
        ]
        if missing_events:
            raise ValueError(f"Event IDs not found: {', '.join(missing_events)}")

        face_rows = session.execute(
            select(
                Face.face_id,
                Face.embedding_id,
                Face.photo_id,
                Face.person_id,
                Face.bbox,
                Face.created_at,
                Person.label,
                Photo.event_id,
                Photo.image_url,
                Photo.thumbnail_url,
            )
            .join(Photo, Photo.photo_id == Face.photo_id)
            .join(Person, Person.person_id == Face.person_id, isouter=True)
            .where(Photo.event_id.in_(event_ids))
            .order_by(Photo.created_at.asc(), Face.created_at.asc())
        ).all()

        max_faces_per_person = max(1, args.max_faces_per_person)
        per_person_counts: dict[tuple[UUID, UUID], int] = defaultdict(int)

        exported_faces: list[dict] = []
        skipped_due_to_limit = 0
        skipped_due_to_label_policy = 0

        for row in face_rows:
            event_id = row.event_id
            person_id = row.person_id

            if person_id is not None:
                key = (event_id, person_id)
                if per_person_counts[key] >= max_faces_per_person:
                    skipped_due_to_limit += 1
                    continue
                per_person_counts[key] += 1

            label_value, label_source = _label_for_face(
                person_id=person_id,
                person_label=row.label,
                face_id=row.face_id,
                only_labeled_persons=args.only_labeled_persons,
                use_person_id_labels=args.use_person_id_labels,
            )
            if label_value is None:
                skipped_due_to_label_policy += 1
                continue

            exported_faces.append(
                {
                    "embedding_id": str(row.embedding_id),
                    "label": label_value,
                    "event_id": str(event_id),
                    "person_id": str(person_id) if person_id is not None else None,
                    "photo_id": str(row.photo_id),
                    "person_label": _normalize_label(row.label),
                    "label_source": label_source,
                    "bbox": row.bbox,
                    "image_url": row.image_url,
                    "thumbnail_url": row.thumbnail_url,
                    "created_at": row.created_at.isoformat()
                    if row.created_at is not None
                    else None,
                }
            )

        export_payload = {
            "generated_at": datetime.now(UTC).isoformat(),
            "events": [
                {
                    "event_id": str(event_id),
                    "event_name": event_name_by_id[event_id],
                }
                for event_id in event_ids
            ],
            "config": {
                "max_faces_per_person": max_faces_per_person,
                "only_labeled_persons": bool(args.only_labeled_persons),
                "use_person_id_labels": bool(args.use_person_id_labels),
            },
            "stats": {
                "faces_scanned": len(face_rows),
                "faces_exported": len(exported_faces),
                "skipped_due_to_limit": skipped_due_to_limit,
                "skipped_due_to_label_policy": skipped_due_to_label_policy,
            },
            "faces": exported_faces,
        }
        return export_payload
    finally:
        session.close()


def main() -> None:
    parser = argparse.ArgumentParser(
        description=(
            "Export benchmark labels from one or more FaceFind events. "
            "Output is compatible with workers/cluster_benchmark.py."
        )
    )
    parser.add_argument(
        "--event-id",
        action="append",
        required=True,
        help=(
            "Event UUID to export. Can be repeated, or passed as comma-separated values."
        ),
    )
    parser.add_argument(
        "--output",
        required=True,
        help="Output JSON file path (e.g. /tmp/cluster-labels.json)",
    )
    parser.add_argument(
        "--max-faces-per-person",
        type=int,
        default=20,
        help="Maximum embeddings exported per person per event",
    )
    parser.add_argument(
        "--only-labeled-persons",
        action="store_true",
        help="Skip persons without a manual person label",
    )
    parser.add_argument(
        "--use-person-id-labels",
        action="store_true",
        help=(
            "Force labels to cluster_<person_id> placeholders, even if person labels exist"
        ),
    )
    parser.add_argument(
        "--indent",
        type=int,
        default=2,
        help="JSON indentation for output file",
    )
    args = parser.parse_args()

    output_path = Path(args.output)
    payload = run_export(args)
    output_path.write_text(
        json.dumps(payload, indent=args.indent) + "\n", encoding="utf-8"
    )

    stats = payload["stats"]
    print(
        json.dumps(
            {
                "output": str(output_path),
                "faces_exported": stats["faces_exported"],
                "faces_scanned": stats["faces_scanned"],
                "events": payload["events"],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
