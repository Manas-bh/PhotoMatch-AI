from __future__ import annotations

import os
import tempfile

import cv2
import numpy as np

from ..schemas.face_schema import BoundingBox


def decode_image_bytes(image_bytes: bytes) -> np.ndarray:
    image_array = np.frombuffer(image_bytes, dtype=np.uint8)
    image = cv2.imdecode(image_array, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("Invalid image content")
    return image


def encode_jpeg(image: np.ndarray, quality: int = 90) -> bytes:
    success, encoded = cv2.imencode(
        ".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), quality]
    )
    if not success:
        raise ValueError("Unable to encode image to JPEG")
    return encoded.tobytes()


def generate_thumbnail(
    image_bytes: bytes, max_size: int = 640, quality: int = 82
) -> bytes:
    image = decode_image_bytes(image_bytes)
    height, width = image.shape[:2]
    scale = min(max_size / max(width, 1), max_size / max(height, 1), 1.0)
    resized = cv2.resize(
        image, (int(width * scale), int(height * scale)), interpolation=cv2.INTER_AREA
    )
    return encode_jpeg(resized, quality=quality)


def crop_face(image: np.ndarray, bbox: BoundingBox) -> np.ndarray:
    height, width = image.shape[:2]
    x1 = max(0, min(width, bbox.x1))
    y1 = max(0, min(height, bbox.y1))
    x2 = max(0, min(width, bbox.x2))
    y2 = max(0, min(height, bbox.y2))

    if x2 <= x1 or y2 <= y1:
        raise ValueError("Bounding box has invalid dimensions")

    return image[y1:y2, x1:x2]


def write_temp_image(image_bytes: bytes, suffix: str = ".jpg") -> str:
    file_descriptor, path = tempfile.mkstemp(suffix=suffix)
    try:
        with os.fdopen(file_descriptor, "wb") as file_obj:
            file_obj.write(image_bytes)
    except Exception:
        os.unlink(path)
        raise
    return path
