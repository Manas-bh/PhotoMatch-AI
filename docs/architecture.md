# FaceFind Architecture

## Overview

FaceFind uses a service-oriented architecture to separate user-facing APIs, asynchronous processing, and AI inference:

1. **Frontend (Next.js)** handles photo ingestion and guest search UI.
2. **Backend (FastAPI)** manages users, events, photo metadata, auth, and search orchestration.
3. **AI Service (FastAPI + InsightFace)** performs face detection and embedding generation.
4. **Worker (Celery)** processes uploads asynchronously and indexes detected faces.
5. **PostgreSQL** stores relational entities.
6. **Qdrant** stores face embeddings for nearest-neighbor retrieval.
7. **Redis** is the Celery broker and backend.
8. **S3/R2 or local storage** stores original images and thumbnails.

## Data flow

### Upload and indexing

1. Photographer drags and drops photos in the web app.
2. Browser compresses each image locally (`max 3000px`, `JPEG quality ~0.8`).
3. Frontend uploads files to `POST /api/upload` in batches.
4. Backend stores image + thumbnail and writes photo rows in PostgreSQL.
5. Backend enqueues `process_photo(photo_id)` Celery jobs.
6. Worker loads photo bytes from storage, calls AI service `/process-image`, and gets all face embeddings.
7. Worker filters low-quality detections, assigns faces to identity clusters using weighted nearest-neighbor scoring, and performs an event-level reconciliation pass to auto-merge high-confidence split clusters.
8. Worker stores face metadata in PostgreSQL and embeddings in Qdrant.

### Guest search

1. Guest submits one or two selfie images.
2. Backend derives embeddings through AI service.
3. Backend searches Qdrant for nearest face vectors.
4. Backend resolves candidate face IDs to photo IDs in PostgreSQL.
5. For two-face search, backend intersects photo sets from both embeddings.

## Scaling strategy

- **Frontend**: stateless, scale behind CDN/load balancer in production. The bundled compose nginx config is single-instance oriented.
- **Backend**: stateless API pods; scale behind a proxy/load balancer that supports service discovery.
- **Workers**: scale by queue depth (`docker compose up --scale worker=N -d` or Kubernetes HPA).
- **Qdrant**: deploy clustered mode for very high volume.
- **PostgreSQL**: add read replicas for heavy reads; partition large tables if needed.
- **Storage**: use cloud object storage with lifecycle policies and CDN.

## Security and privacy

- JWT authentication for photographer operations.
- Event-scoped sharing model via share tokens.
- CORS and request size controls.
- Replace `AUTH_DISABLED=true` before production deployment.
