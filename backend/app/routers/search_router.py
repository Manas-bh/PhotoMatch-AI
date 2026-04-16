from __future__ import annotations

import os
from uuid import UUID

import numpy as np
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from ..dependencies import get_db, get_optional_user
from ..models.event_model import Event
from ..models.user_model import User
from ..schemas.photo_schema import PhotoRead, PhotoSearchResponse
from ..services.face_service import (
    FaceService,
    FaceServiceResponseError,
    FaceServiceUnavailableError,
)
from ..services.search_service import SearchService
from ..utils.image_utils import crop_face, decode_image_bytes, write_temp_image

router = APIRouter(tags=["search"])


async def _embedding_from_upload(
    file: UploadFile, face_service: FaceService
) -> np.ndarray:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Selfie must be an image"
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image is empty"
        )

    temp_path = write_temp_image(image_bytes)
    try:
        try:
            bboxes = face_service.detect_faces(temp_path)
        except FaceServiceUnavailableError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Face recognition service is temporarily unavailable",
            ) from exc
        except FaceServiceResponseError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Face recognition service returned an invalid response",
            ) from exc

        if not bboxes:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="No face detected",
            )

        bboxes = sorted(bboxes, key=lambda item: item.score, reverse=True)
        try:
            image = decode_image_bytes(image_bytes)
            face_crop = crop_face(image, bboxes[0])
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            ) from exc
        try:
            return face_service.generate_embedding(face_crop)
        except FaceServiceUnavailableError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Face recognition service is temporarily unavailable",
            ) from exc
        except FaceServiceResponseError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Face recognition service returned an invalid response",
            ) from exc
    finally:
        os.unlink(temp_path)


def _resolve_search_event_id(
    *,
    event_id: UUID | None,
    share_token: str | None,
    db: Session,
    user: User | None,
) -> UUID:
    if event_id is not None and share_token is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either event_id or share_token, not both",
        )

    if event_id is None and share_token is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An event_id or share_token is required",
        )

    if event_id is not None:
        event = db.get(Event, event_id)
        if event is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
            )
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required",
                headers={"WWW-Authenticate": "Bearer"},
            )
        if event.user_id != user.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden"
            )
        return event.event_id

    event = db.query(Event).filter(Event.share_token == share_token).first()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )
    return event.event_id


@router.post("/search-face", response_model=PhotoSearchResponse)
async def search_face(
    selfie: UploadFile = File(...),
    event_id: UUID | None = Form(default=None),
    share_token: str | None = Form(default=None),
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
) -> PhotoSearchResponse:
    face_service = FaceService()
    search_service = SearchService(db)
    scoped_event_id = _resolve_search_event_id(
        event_id=event_id, share_token=share_token, db=db, user=user
    )

    photos = search_service.search_face(
        await _embedding_from_upload(selfie, face_service),
        event_id=scoped_event_id,
    )
    return PhotoSearchResponse(
        photos=[PhotoRead.model_validate(photo) for photo in photos]
    )


@router.post("/search-two-faces", response_model=PhotoSearchResponse)
async def search_two_faces(
    selfie1: UploadFile = File(...),
    selfie2: UploadFile = File(...),
    event_id: UUID | None = Form(default=None),
    share_token: str | None = Form(default=None),
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
) -> PhotoSearchResponse:
    face_service = FaceService()
    search_service = SearchService(db)
    scoped_event_id = _resolve_search_event_id(
        event_id=event_id, share_token=share_token, db=db, user=user
    )

    photos = search_service.search_two_faces(
        await _embedding_from_upload(selfie1, face_service),
        await _embedding_from_upload(selfie2, face_service),
        event_id=scoped_event_id,
    )
    return PhotoSearchResponse(
        photos=[PhotoRead.model_validate(photo) for photo in photos]
    )
