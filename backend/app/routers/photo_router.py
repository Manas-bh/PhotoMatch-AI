from __future__ import annotations

from pathlib import Path
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from ..celery_app import celery_app
from ..dependencies import get_current_user, get_db
from ..models.event_model import Event
from ..models.user_model import User
from ..schemas.photo_schema import PhotoRead, UploadResponse
from ..services.photo_service import PhotoService
from ..utils.image_utils import generate_thumbnail
from ..utils.storage import StorageService

router = APIRouter(tags=["photos"])


@router.post(
    "/upload", response_model=UploadResponse, status_code=status.HTTP_201_CREATED
)
async def upload_photos(
    event_id: UUID = Form(...),
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UploadResponse:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )
    if event.user_id != user.user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")

    storage = StorageService()
    photo_service = PhotoService(db)

    uploaded: list[PhotoRead] = []
    for file in files:
        if not file.content_type or not file.content_type.startswith("image/"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only image files are allowed",
            )

        image_bytes = await file.read()
        if not image_bytes:
            continue

        suffix = Path(file.filename or "upload.jpg").suffix or ".jpg"
        image_key = f"events/{event_id}/photos/{uuid4()}{suffix}"
        thumb_key = f"events/{event_id}/thumbnails/{uuid4()}.jpg"

        image_url = storage.upload_bytes(image_bytes, image_key, file.content_type)
        thumbnail_url = ""
        photo = None

        try:
            thumbnail_url = storage.upload_bytes(
                generate_thumbnail(image_bytes),
                thumb_key,
                "image/jpeg",
            )

            photo = photo_service.create_photo(event_id=event_id, url=image_url)
            photo.thumbnail_url = thumbnail_url
            db.flush()
            db.commit()
            db.refresh(photo)

            celery_app.send_task("workers.process_photo", args=[str(photo.photo_id)])
        except Exception as exc:
            db.rollback()

            if photo is not None and photo.photo_id is not None:
                persisted_photo = db.get(type(photo), photo.photo_id)
                if persisted_photo is not None:
                    db.delete(persisted_photo)
                    db.commit()

            storage.delete(image_url)
            if thumbnail_url:
                storage.delete(thumbnail_url)

            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Failed to queue photo for processing",
            ) from exc

        uploaded.append(PhotoRead.model_validate(photo))

    return UploadResponse(uploaded=uploaded, queued_jobs=len(uploaded))


@router.get("/events/{event_id}/photos", response_model=list[PhotoRead])
def list_event_photos(
    event_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[PhotoRead]:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )
    if event.user_id != user.user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")

    photos = PhotoService(db).list_photos(event_id)
    return [PhotoRead.model_validate(photo) for photo in photos]


@router.get("/events/shared/{share_token}/photos", response_model=list[PhotoRead])
def list_shared_event_photos(
    share_token: str, db: Session = Depends(get_db)
) -> list[PhotoRead]:
    event = db.query(Event).filter(Event.share_token == share_token).first()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    photos = PhotoService(db).list_photos(event.event_id)
    return [PhotoRead.model_validate(photo) for photo in photos]
