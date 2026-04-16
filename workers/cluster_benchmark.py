from __future__ import annotations

import argparse
import json
from dataclasses import dataclass
from itertools import combinations
from pathlib import Path
from typing import Any
from uuid import UUID

import numpy as np
from sqlalchemy import select

from backend.app.database import SessionLocal, ensure_person_identity_schema
from backend.app.models.face_model import Face
from backend.app.models.photo_model import Photo
from backend.app.services.vector_service import VectorService


@dataclass
class LabeledSample:
    embedding_id: str
    label: str
    event_id: str
    person_id: str | None
    vector: np.ndarray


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


def _safe_div(numerator: float, denominator: float) -> float:
    if denominator == 0:
        return 0.0
    return numerator / denominator


def _precision_recall_f1(tp: int, fp: int, fn: int) -> tuple[float, float, float]:
    precision = _safe_div(tp, tp + fp)
    recall = _safe_div(tp, tp + fn)
    f1 = _safe_div(2.0 * precision * recall, precision + recall)
    return (precision, recall, f1)


def _iter_chunks(values: list[str], chunk_size: int) -> list[list[str]]:
    chunks: list[list[str]] = []
    for offset in range(0, len(values), chunk_size):
        chunks.append(values[offset : offset + chunk_size])
    return chunks


def _coerce_label_entries(payload: Any) -> list[dict[str, str]]:
    if isinstance(payload, dict) and isinstance(payload.get("faces"), list):
        payload = payload["faces"]

    if isinstance(payload, dict):
        entries: list[dict[str, str]] = []
        for embedding_id, label in payload.items():
            if isinstance(label, str):
                entries.append({"embedding_id": str(embedding_id), "label": label})
        return entries

    if isinstance(payload, list):
        entries = []
        for item in payload:
            if not isinstance(item, dict):
                continue
            embedding_id = item.get("embedding_id")
            label = item.get("label")
            if not isinstance(embedding_id, str) or not isinstance(label, str):
                continue

            entry: dict[str, str] = {
                "embedding_id": embedding_id,
                "label": label,
            }
            event_id = item.get("event_id")
            if isinstance(event_id, str) and event_id:
                entry["event_id"] = event_id
            entries.append(entry)
        return entries

    return []


def _load_labels(path: Path) -> list[dict[str, str]]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    entries = _coerce_label_entries(payload)
    dedup: dict[str, dict[str, str]] = {}
    for entry in entries:
        dedup[entry["embedding_id"]] = entry
    return list(dedup.values())


def _pair_stats(samples: list[LabeledSample]) -> dict[str, Any]:
    pairs: list[tuple[bool, bool, float]] = []
    positive_similarities: list[float] = []
    negative_similarities: list[float] = []

    for left, right in combinations(samples, 2):
        same_label = left.label == right.label
        same_person = (
            left.person_id is not None
            and right.person_id is not None
            and left.person_id == right.person_id
        )
        similarity = float(np.dot(left.vector, right.vector))
        pairs.append((same_label, same_person, similarity))
        if same_label:
            positive_similarities.append(similarity)
        else:
            negative_similarities.append(similarity)

    tp = sum(1 for same_label, same_person, _ in pairs if same_label and same_person)
    fp = sum(
        1 for same_label, same_person, _ in pairs if (not same_label) and same_person
    )
    fn = sum(
        1 for same_label, same_person, _ in pairs if same_label and (not same_person)
    )
    precision, recall, f1 = _precision_recall_f1(tp, fp, fn)

    return {
        "pairs": pairs,
        "positive_similarities": positive_similarities,
        "negative_similarities": negative_similarities,
        "current_metrics": {
            "precision": precision,
            "recall": recall,
            "f1": f1,
            "tp": tp,
            "fp": fp,
            "fn": fn,
        },
    }


def _threshold_sweep(
    pairs: list[tuple[bool, bool, float]],
    *,
    threshold_min: float,
    threshold_max: float,
    threshold_step: float,
) -> dict[str, Any]:
    best: dict[str, Any] | None = None
    threshold = threshold_min
    while threshold <= threshold_max + 1e-9:
        tp = 0
        fp = 0
        fn = 0
        for same_label, _, similarity in pairs:
            predicted_same = similarity >= threshold
            if same_label and predicted_same:
                tp += 1
            elif (not same_label) and predicted_same:
                fp += 1
            elif same_label and (not predicted_same):
                fn += 1

        precision, recall, f1 = _precision_recall_f1(tp, fp, fn)
        candidate = {
            "threshold": round(threshold, 4),
            "precision": precision,
            "recall": recall,
            "f1": f1,
            "tp": tp,
            "fp": fp,
            "fn": fn,
        }
        if best is None or candidate["f1"] > best["f1"]:
            best = candidate
        threshold += threshold_step

    return best or {
        "threshold": round(threshold_min, 4),
        "precision": 0.0,
        "recall": 0.0,
        "f1": 0.0,
        "tp": 0,
        "fp": 0,
        "fn": 0,
    }


def _percentiles(values: list[float]) -> dict[str, float]:
    if not values:
        return {"p10": 0.0, "p25": 0.0, "p50": 0.0, "p75": 0.0, "p90": 0.0}

    arr = np.array(values, dtype=float)
    return {
        "p10": float(np.percentile(arr, 10)),
        "p25": float(np.percentile(arr, 25)),
        "p50": float(np.percentile(arr, 50)),
        "p75": float(np.percentile(arr, 75)),
        "p90": float(np.percentile(arr, 90)),
    }


def _recommendations(
    *,
    positive_similarities: list[float],
    negative_similarities: list[float],
    best_threshold: float,
) -> dict[str, float]:
    if positive_similarities and negative_similarities:
        pos_p25 = float(np.percentile(np.array(positive_similarities), 25))
        neg_p95 = float(np.percentile(np.array(negative_similarities), 95))
        match_threshold = (pos_p25 + neg_p95) / 2.0
        strong_threshold = max(
            match_threshold + 0.04,
            float(np.percentile(np.array(positive_similarities), 50)),
        )
    else:
        match_threshold = best_threshold
        strong_threshold = min(0.99, best_threshold + 0.05)

    return {
        "PERSON_MATCH_THRESHOLD": round(max(0.0, min(0.99, match_threshold)), 3),
        "PERSON_MATCH_STRONG_THRESHOLD": round(
            max(0.0, min(0.99, strong_threshold)), 3
        ),
        "PERSON_RECONCILE_MERGE_THRESHOLD": round(
            max(0.0, min(0.99, best_threshold)), 3
        ),
    }


def run_benchmark(args: argparse.Namespace) -> dict[str, Any]:
    labels_path = Path(args.labels)
    label_entries = _load_labels(labels_path)
    if not label_entries:
        raise ValueError("No valid label entries were found in the labels file")

    ensure_person_identity_schema()
    db = SessionLocal()
    vector_service = VectorService()
    try:
        label_by_embedding = {
            entry["embedding_id"]: entry["label"] for entry in label_entries
        }
        requested_event_by_embedding = {
            entry["embedding_id"]: entry.get("event_id") for entry in label_entries
        }
        embedding_ids = list(label_by_embedding.keys())

        rows = db.execute(
            select(Face.embedding_id, Face.person_id, Photo.event_id)
            .join(Photo, Photo.photo_id == Face.photo_id)
            .where(Face.embedding_id.in_(embedding_ids))
        ).all()

        face_meta: dict[str, tuple[str, str | None]] = {}
        for row in rows:
            face_meta[str(row.embedding_id)] = (
                str(row.event_id),
                str(row.person_id) if row.person_id is not None else None,
            )

        vector_by_embedding: dict[str, np.ndarray] = {}
        for chunk in _iter_chunks(embedding_ids, 128):
            records = vector_service.get_vectors(chunk)
            for record in records:
                normalized = _normalize_vector(record.vector)
                if normalized is not None:
                    vector_by_embedding[str(record.id)] = normalized

        forced_event_id = str(UUID(args.event_id)) if args.event_id else None
        samples: list[LabeledSample] = []
        skipped = {
            "missing_face": 0,
            "missing_vector": 0,
            "event_mismatch": 0,
        }
        for embedding_id, label in label_by_embedding.items():
            meta = face_meta.get(embedding_id)
            if meta is None:
                skipped["missing_face"] += 1
                continue

            event_id, person_id = meta
            requested_event = requested_event_by_embedding.get(embedding_id)
            if requested_event and requested_event != event_id:
                skipped["event_mismatch"] += 1
                continue
            if forced_event_id and forced_event_id != event_id:
                skipped["event_mismatch"] += 1
                continue

            vector = vector_by_embedding.get(embedding_id)
            if vector is None:
                skipped["missing_vector"] += 1
                continue

            samples.append(
                LabeledSample(
                    embedding_id=embedding_id,
                    label=label,
                    event_id=event_id,
                    person_id=person_id,
                    vector=vector,
                )
            )

        if len(samples) < 2:
            raise ValueError("Need at least two labeled samples with vectors")

        pair_stats = _pair_stats(samples)
        pairs = pair_stats["pairs"]
        positive_pairs = sum(1 for same_label, _, _ in pairs if same_label)
        negative_pairs = len(pairs) - positive_pairs
        if positive_pairs == 0:
            raise ValueError("No positive (same-label) pairs were found")

        best_threshold = _threshold_sweep(
            pairs,
            threshold_min=args.threshold_min,
            threshold_max=args.threshold_max,
            threshold_step=args.threshold_step,
        )

        recommendations = _recommendations(
            positive_similarities=pair_stats["positive_similarities"],
            negative_similarities=pair_stats["negative_similarities"],
            best_threshold=float(best_threshold["threshold"]),
        )

        return {
            "labels_file": str(labels_path),
            "samples_total_requested": len(label_entries),
            "samples_used": len(samples),
            "samples_skipped": skipped,
            "events_seen": sorted({sample.event_id for sample in samples}),
            "unique_labels": len({sample.label for sample in samples}),
            "pair_counts": {
                "total": len(pairs),
                "same_label": positive_pairs,
                "different_label": negative_pairs,
            },
            "current_cluster_metrics": pair_stats["current_metrics"],
            "similarity_distribution": {
                "same_label": _percentiles(pair_stats["positive_similarities"]),
                "different_label": _percentiles(pair_stats["negative_similarities"]),
            },
            "threshold_sweep_best": best_threshold,
            "recommended_env": recommendations,
        }
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(
        description=(
            "Evaluate FaceFind clustering against labeled embeddings and suggest thresholds"
        )
    )
    parser.add_argument("--labels", required=True, help="Path to labels JSON file")
    parser.add_argument(
        "--event-id",
        required=False,
        help="Optional event UUID to benchmark only one event",
    )
    parser.add_argument(
        "--threshold-min", type=float, default=0.5, help="Threshold sweep min"
    )
    parser.add_argument(
        "--threshold-max", type=float, default=0.95, help="Threshold sweep max"
    )
    parser.add_argument(
        "--threshold-step", type=float, default=0.01, help="Threshold sweep step"
    )
    parser.add_argument(
        "--output", required=False, help="Optional path to write JSON report"
    )
    args = parser.parse_args()

    if args.threshold_step <= 0:
        raise ValueError("--threshold-step must be > 0")
    if args.threshold_min > args.threshold_max:
        raise ValueError("--threshold-min must be <= --threshold-max")

    result = run_benchmark(args)
    output = json.dumps(result, indent=2)
    print(output)
    if args.output:
        Path(args.output).write_text(output + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
