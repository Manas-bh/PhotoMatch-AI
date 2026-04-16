# Setup Guide

## Prerequisites

- Docker and Docker Compose plugin
- At least 8 GB RAM (InsightFace + OpenCV + Qdrant)

## Local development

1. From repo root, create environment file:

```bash
cp .env.example .env
```

2. Build and run all services:

```bash
docker compose up --build
```

2a. Optional: run with file watching (auto sync/restart/rebuild):

```bash
docker compose up --watch
```

Watch behavior in this repo:

- `frontend`: rebuilds when `frontend/` changes.
- `backend`: syncs `backend/` and restarts service on change; rebuilds on `backend/requirements.txt`.
- `ai_service`: syncs `ai_service/` and restarts service on change; rebuilds on `ai_service/requirements.txt`.
- `worker`: syncs `backend/` + `workers/` and restarts service on change; rebuilds on `workers/requirements.txt`.

3. Open the app:

- `http://localhost`

4. Optional: scale ingestion throughput:

```bash
docker compose up --scale worker=4 -d
```

5. Optional: run the frontend without nginx during local UI work:

```bash
cd frontend
npm install
BACKEND_PROXY_URL=http://127.0.0.1:8000 npm run dev
```

The frontend now proxies `/api/*` to `BACKEND_PROXY_URL` during standalone Next.js development. In the compose stack, nginx still owns `/api/*`.

## Face model runtime configuration

- `AI_MODEL_NAME` controls the pretrained InsightFace bundle (default `buffalo_s`).
- `AI_ONNX_PROVIDERS` controls ONNX Runtime providers (comma-separated), for example:
  - CPU: `CPUExecutionProvider`
  - GPU: `CUDAExecutionProvider,CPUExecutionProvider`
- Keep `AI_EMBEDDING_SIZE` and backend `QDRANT_VECTOR_SIZE` aligned.
- Identity grouping during indexing is controlled by:
  - `PERSON_MATCH_THRESHOLD`
  - `PERSON_MATCH_STRONG_THRESHOLD`
  - `PERSON_MATCH_PROBE_K`
  - `PERSON_MATCH_TOP_SCORES_PER_PERSON`
  - `PERSON_MATCH_MIN_SCORE_FLOOR`
  - `PERSON_MATCH_RANK_*` weights
- Low-quality detections are filtered before clustering:
  - `PERSON_QUALITY_MIN_BBOX_SCORE`
  - `PERSON_QUALITY_MIN_FACE_SIZE_PX`
  - `PERSON_QUALITY_MIN_FACE_AREA_RATIO`
  - `PERSON_QUALITY_MIN_FACE_ASPECT_RATIO`
  - `PERSON_QUALITY_MAX_FACE_ASPECT_RATIO`
- Automatic reconciliation pass for split clusters is controlled by:
  - `PERSON_RECONCILE_ENABLED`
  - `PERSON_RECONCILE_MIN_FACES`
  - `PERSON_RECONCILE_SAMPLES_PER_PERSON`
  - `PERSON_RECONCILE_MERGE_THRESHOLD`
  - `PERSON_RECONCILE_MAX_PERSONS`
  - `PERSON_RECONCILE_MAX_PAIRS`

## Production notes

- Set `AUTH_DISABLED=false`.
- Use the dashboard sign-in/register flow, or seed photographer accounts through the backend before production use.
- Use strong `JWT_SECRET_KEY`.
- Configure `STORAGE_BACKEND=s3` with R2/S3 credentials.
- Put services behind TLS termination.
- Use managed PostgreSQL, Redis, and Qdrant.
- Add centralized logs and metrics (Prometheus/Grafana/OpenTelemetry).

## API smoke checks

- `GET /api/health`
- `POST /api/events`
- `POST /api/upload`
- `POST /api/search-face`
- `POST /api/search-two-faces`

## Troubleshooting

- If the stack has just booted, short-lived 502s can happen while backend, AI service, and frontend are still warming up.
- If AI model initialization fails on first boot, restart `ai_service` once caches are available.
- If uploads fail with 413, increase `client_max_body_size` in `infrastructure/nginx/nginx.conf`.
- If search quality is low, tune Qdrant `limit` and score thresholds.

## Clustering benchmark tool

Use the worker benchmark utility to calibrate identity thresholds from labeled embeddings:

```bash
docker compose exec -T worker python workers/export_cluster_labels.py \
  --event-id <event-uuid> \
  --output /tmp/cluster-labels.json

docker compose exec -T worker python workers/cluster_benchmark.py \
  --labels /tmp/cluster-labels.json
```

See `docs/clustering.md` for labels format, event-scoped benchmarking, and tuning workflow.
