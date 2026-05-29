from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import settings
from .database import Base, engine, ensure_person_identity_schema
from .models import event_model, face_model, person_model, photo_model, user_model
from .routers.auth_router import router as auth_router
from .routers.event_router import router as event_router
from .routers.face_crop_router import router as face_crop_router
from .routers.photo_router import router as photo_router
from .routers.search_router import router as search_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_person_identity_schema()
    yield


app = FastAPI(title=settings.app_name, version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(event_router)
app.include_router(photo_router)
app.include_router(search_router)
app.include_router(face_crop_router)

if settings.storage_backend == "local":
    media_root = Path(settings.local_storage_path)
    media_root.mkdir(parents=True, exist_ok=True)
    app.mount("/media", StaticFiles(directory=media_root), name="media")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "backend"}
