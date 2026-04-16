from __future__ import annotations

from pathlib import Path
from typing import Any
from uuid import UUID

import cv2
import numpy as np
import requests

from ..config import settings
from ..schemas.face_schema import BoundingBox
from .vector_service import VectorService


class FaceServiceError(Exception):
    pass


class FaceServiceUnavailableError(FaceServiceError):
    pass


class FaceServiceResponseError(FaceServiceError):
    pass


class FaceService:
    def __init__(self, vector_service: VectorService | None = None) -> None:
        self.vector_service = vector_service or VectorService()

    def _post_to_ai(self, path: str, files: dict[str, Any]) -> requests.Response:
        try:
            response = requests.post(
                f"{settings.ai_service_url}{path}",
                files=files,
                timeout=settings.ai_timeout_seconds,
            )
        except requests.RequestException as exc:
            raise FaceServiceUnavailableError("AI service is unavailable") from exc

        if response.status_code >= 500:
            raise FaceServiceUnavailableError("AI service is unavailable")

        if response.status_code >= 400:
            raise FaceServiceResponseError(
                f"AI service rejected the request with status {response.status_code}"
            )

        return response

    def detect_faces(self, image_path: str) -> list[BoundingBox]:
        file_name = Path(image_path).name
        with open(image_path, "rb") as image_file:
            response = self._post_to_ai(
                "/detect-faces",
                {"file": (file_name, image_file, "image/jpeg")},
            )
        try:
            payload = response.json()
        except ValueError as exc:
            raise FaceServiceResponseError(
                "AI service returned invalid JSON for face detection"
            ) from exc
        return [BoundingBox.model_validate(item) for item in payload.get("boxes", [])]

    def generate_embedding(self, face_image: np.ndarray) -> np.ndarray:
        success, encoded = cv2.imencode(".jpg", face_image)
        if not success:
            raise ValueError("Unable to encode face image")

        response = self._post_to_ai(
            "/generate-embedding",
            {"file": ("face.jpg", encoded.tobytes(), "image/jpeg")},
        )
        try:
            payload = response.json()
            return np.array(payload["embedding"], dtype=np.float32)
        except (KeyError, TypeError, ValueError) as exc:
            raise FaceServiceResponseError(
                "AI service returned an invalid embedding response"
            ) from exc

    def store_face_embedding(self, face_id: UUID, embedding: np.ndarray) -> None:
        self.vector_service.insert_embedding(
            vector=embedding.astype(float).tolist(),
            payload={
                "face_id": str(face_id),
                "embedding_id": str(face_id),
            },
        )

    def process_image(self, image_path: str) -> list[dict[str, Any]]:
        file_name = Path(image_path).name
        with open(image_path, "rb") as image_file:
            response = self._post_to_ai(
                "/process-image",
                {"file": (file_name, image_file, "image/jpeg")},
            )
        try:
            payload = response.json()
        except ValueError as exc:
            raise FaceServiceResponseError(
                "AI service returned invalid JSON for image processing"
            ) from exc
        return payload.get("results", [])
