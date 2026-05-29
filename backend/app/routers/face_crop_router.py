from __future__ import annotations

import io
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from PIL import Image
from sqlalchemy.orm import Session

from ..dependencies import get_db
from ..models.face_model import Face
from ..models.photo_model import Photo
from ..utils.storage import StorageService

logger = logging.getLogger(__name__)

router = APIRouter(tags=["faces"])

_storage = StorageService()


@router.get("/faces/{face_id}/crop")
def get_face_crop(
    face_id: UUID,
    db: Session = Depends(get_db),
) -> Response:
    """Return a cropped face thumbnail for the given face_id."""
    face = db.get(Face, face_id)
    if face is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Face not found"
        )

    photo = db.get(Photo, face.photo_id)
    if photo is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Photo not found"
        )

    try:
        image_bytes = _storage.download_bytes(photo.image_url)
    except Exception:
        logger.exception("Failed to download photo %s", photo.photo_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to load source image",
        )

    try:
        img = Image.open(io.BytesIO(image_bytes))
        img = img.convert("RGB")

        bbox = face.bbox
        x1, y1, x2, y2 = bbox["x1"], bbox["y1"], bbox["x2"], bbox["y2"]

        # Add 25% padding around the face
        face_w = x2 - x1
        face_h = y2 - y1
        pad_x = face_w * 0.25
        pad_y = face_h * 0.25

        crop_x1 = max(0, x1 - pad_x)
        crop_y1 = max(0, y1 - pad_y)
        crop_x2 = min(img.width, x2 + pad_x)
        crop_y2 = min(img.height, y2 + pad_y)

        # Make it square
        crop_w = crop_x2 - crop_x1
        crop_h = crop_y2 - crop_y1
        max_dim = max(crop_w, crop_h)
        center_x = (crop_x1 + crop_x2) / 2
        center_y = (crop_y1 + crop_y2) / 2

        sq_x1 = max(0, center_x - max_dim / 2)
        sq_y1 = max(0, center_y - max_dim / 2)
        sq_x2 = min(img.width, sq_x1 + max_dim)
        sq_y2 = min(img.height, sq_y1 + max_dim)

        cropped = img.crop((int(sq_x1), int(sq_y1), int(sq_x2), int(sq_y2)))
        cropped = cropped.resize((200, 200), Image.LANCZOS)

        output = io.BytesIO()
        cropped.save(output, format="JPEG", quality=85)
        jpeg_bytes = output.getvalue()

    except Exception:
        logger.exception("Failed to crop face %s", face_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate face crop",
        )

    return Response(
        content=jpeg_bytes,
        media_type="image/jpeg",
        headers={
            "Cache-Control": "public, max-age=86400",
            "Content-Disposition": f'inline; filename="face_{face_id}.jpg"',
        },
    )
