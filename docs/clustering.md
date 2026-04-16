# Clustering Tuning Guide

This guide describes how FaceFind assigns faces to people, how automatic reconciliation works, and how to tune thresholds using labeled data.

## Runtime behavior

During indexing, workers now run three clustering stages:

1. **Quality gate**: low-quality detections are skipped to avoid noisy embeddings.
2. **Weighted assignment**: incoming embeddings are matched to existing event persons using a weighted score from best match, top-k average, median similarity, vote count, and centroid similarity.
3. **Event reconciliation**: a second pass merges high-confidence split clusters based on centroid similarity.

## Environment variables

Identity assignment:

- `PERSON_MATCH_THRESHOLD`
- `PERSON_MATCH_STRONG_THRESHOLD`
- `PERSON_MATCH_PROBE_K`
- `PERSON_MATCH_TOP_SCORES_PER_PERSON`
- `PERSON_MATCH_MIN_VOTES`
- `PERSON_MATCH_MIN_SCORE_FLOOR`
- `PERSON_MATCH_VOTE_NORM`
- `PERSON_MATCH_RANK_BEST_WEIGHT`
- `PERSON_MATCH_RANK_TOP_AVG_WEIGHT`
- `PERSON_MATCH_RANK_MEDIAN_WEIGHT`
- `PERSON_MATCH_RANK_VOTE_WEIGHT`

Quality gate:

- `PERSON_QUALITY_MIN_BBOX_SCORE`
- `PERSON_QUALITY_MIN_FACE_SIZE_PX`
- `PERSON_QUALITY_MIN_FACE_AREA_RATIO`
- `PERSON_QUALITY_MIN_FACE_ASPECT_RATIO`
- `PERSON_QUALITY_MAX_FACE_ASPECT_RATIO`

Reconciliation:

- `PERSON_RECONCILE_ENABLED`
- `PERSON_RECONCILE_MIN_FACES`
- `PERSON_RECONCILE_SAMPLES_PER_PERSON`
- `PERSON_RECONCILE_MERGE_THRESHOLD`
- `PERSON_RECONCILE_MAX_PERSONS`
- `PERSON_RECONCILE_MAX_PAIRS`

## Labeled benchmark workflow

Use the benchmark tool to estimate better thresholds from labeled embeddings.

### 1) Export labels JSON (recommended)

Export directly from one or more events:

```bash
docker compose exec -T worker python workers/export_cluster_labels.py \
  --event-id <event-uuid> \
  --output /tmp/cluster-labels.json
```

Useful flags:

- `--event-id` can be repeated or comma-separated
- `--max-faces-per-person 20` limits per-person sample size
- `--only-labeled-persons` includes only persons that have manual labels
- `--use-person-id-labels` forces neutral placeholder labels per person id

### 2) (Alternative) Prepare labels JSON manually

Supported formats:

- List format:

```json
[
  { "embedding_id": "...", "label": "person_a", "event_id": "..." },
  { "embedding_id": "...", "label": "person_b" }
]
```

- Map format:

```json
{
  "embedding-id-1": "person_a",
  "embedding-id-2": "person_b"
}
```

### 3) Run benchmark

```bash
docker compose exec -T worker python workers/cluster_benchmark.py \
  --labels /app/labels.json
```

Optional flags:

- `--event-id <uuid>`: benchmark one event only
- `--threshold-min`, `--threshold-max`, `--threshold-step`: threshold sweep bounds
- `--output /app/cluster-report.json`: save JSON report

### 4) Apply recommendations

The tool outputs:

- current pairwise clustering precision/recall/F1
- similarity distributions for same-label and different-label pairs
- best threshold from sweep
- suggested env values for:
  - `PERSON_MATCH_THRESHOLD`
  - `PERSON_MATCH_STRONG_THRESHOLD`
  - `PERSON_RECONCILE_MERGE_THRESHOLD`

Use those values in `.env`, restart worker/backend, and re-benchmark.

## Practical tuning tips

- If you see **split identities**: decrease `PERSON_MATCH_THRESHOLD` slightly and/or decrease `PERSON_RECONCILE_MERGE_THRESHOLD`.
- If you see **wrong merges**: increase `PERSON_RECONCILE_MERGE_THRESHOLD` and/or increase quality gate strictness.
- If event identities are highly variable (pose/lighting): increase `PERSON_MATCH_PROBE_K` and `PERSON_MATCH_TOP_SCORES_PER_PERSON`.
- Keep changes small and iterate with labeled data.
