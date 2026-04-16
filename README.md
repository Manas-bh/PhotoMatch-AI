# FaceFind

FaceFind is a production-oriented event photo platform where photographers upload event images and guests retrieve their photos using facial recognition.

## What this monorepo includes

- `frontend`: Next.js web app for photographers and guests.
- `backend`: FastAPI API, event/photo metadata, auth, and search orchestration.
- `ai_service`: InsightFace-based face detection and embedding generation service.
- `workers`: Celery workers for asynchronous face indexing.
- `infrastructure`: Nginx reverse proxy configuration.
- `docs`: architecture and setup guides.
- `mobile`: placeholder for future mobile clients.

## Core capabilities

- Photographer flow: create events, upload compressed photos, share event links.
- Guest flow: upload selfie, retrieve matching photos, search photos containing two people.
- Scales to large events via asynchronous processing and horizontally scalable workers. Backend/frontend horizontal scaling in production should sit behind an external load balancer or a proxy with service discovery.
- Uses PostgreSQL for relational data and Qdrant for high-dimensional vector search.

## Quick start

1. Copy environment template:

```bash
cp .env.example .env
```

2. Start all services:

```bash
docker compose up --build
```

3. Access services:

- App via Nginx: `http://localhost`
- Backend API (through Nginx): `http://localhost/api`
- Backend direct: not exposed by default in `docker-compose.yml`
- AI service direct: not exposed by default in `docker-compose.yml`
- Qdrant dashboard: `http://localhost:6333/dashboard`

## Horizontal scaling

You can scale workers locally:

```bash
docker compose up --scale worker=6 -d
```

For production, run managed Redis/PostgreSQL/Qdrant and object storage (S3 or Cloudflare R2), then scale backend and workers behind load balancing. The bundled nginx config is a single-instance compose proxy, not a production service-discovery layer.

## Documentation

- `docs/architecture.md`: service architecture and data flow.
- `docs/setup.md`: local and production deployment guidance.
- `docs/clustering.md`: identity clustering logic and threshold tuning workflow.
