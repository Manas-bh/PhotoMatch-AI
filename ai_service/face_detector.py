from __future__ import annotations

import logging
from dataclasses import dataclass

import cv2
import numpy as np

from .config import settings

logger = logging.getLogger(__name__)


@dataclass
class BoundingBox:
    x1: int
    y1: int
    x2: int
    y2: int
    score: float


class FaceDetector:
    def __init__(self) -> None:
        self._detector = None
        self.init_error: str | None = None
        self._model_name = settings.ai_model_name
        self._providers = settings.onnx_providers
        self._cascade = cv2.CascadeClassifier(
            cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        )
        if self._cascade.empty():
            self.init_error = "OpenCV Haar cascade failed to load"
            logger.error(self.init_error)

        try:
            from insightface.app import FaceAnalysis

            detector = FaceAnalysis(name=self._model_name, providers=self._providers)
            detector.prepare(
                ctx_id=0 if settings.uses_gpu else -1,
                det_size=(settings.ai_detector_size, settings.ai_detector_size),
            )
            self._detector = detector
            logger.info(
                "InsightFace detector initialized: name=%s providers=%s",
                self._model_name,
                self._providers,
            )
        except Exception as exc:
            self.init_error = str(exc)
            logger.warning(
                "InsightFace detector unavailable; using OpenCV fallback: %s", exc
            )

    @property
    def using_fallback(self) -> bool:
        return self._detector is None

    @property
    def mode(self) -> str:
        if self.using_fallback:
            return "opencv-fallback"
        return f"insightface:{self._model_name}"

    def status(self) -> dict[str, str | bool | None]:
        fallback_ready = self.using_fallback and not self._cascade.empty()
        return {
            "ready": (not self.using_fallback) or fallback_ready,
            "mode": self.mode,
            "detail": self.init_error,
        }

    @staticmethod
    def _normalize_bbox(
        box: BoundingBox, image_shape: tuple[int, ...]
    ) -> BoundingBox | None:
        height, width = image_shape[:2]
        x1 = max(0, min(width, box.x1))
        y1 = max(0, min(height, box.y1))
        x2 = max(0, min(width, box.x2))
        y2 = max(0, min(height, box.y2))
        if x2 <= x1 or y2 <= y1:
            return None
        return BoundingBox(x1=x1, y1=y1, x2=x2, y2=y2, score=box.score)

    def detect_faces(self, image: np.ndarray) -> list[BoundingBox]:
        if self._detector is not None:
            faces = self._detector.get(image)
            detections: list[BoundingBox] = []
            for face in faces:
                x1, y1, x2, y2 = [int(v) for v in face.bbox]
                score = float(getattr(face, "det_score", 1.0))
                normalized = self._normalize_bbox(
                    BoundingBox(x1=x1, y1=y1, x2=x2, y2=y2, score=score),
                    image.shape,
                )
                if normalized is not None:
                    detections.append(normalized)
            return detections

        if self._cascade.empty():
            raise RuntimeError("No face detector backend is available")

        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        candidates = self._cascade.detectMultiScale(
            gray, scaleFactor=1.1, minNeighbors=5, minSize=(40, 40)
        )
        detections: list[BoundingBox] = []
        for x, y, w, h in candidates:
            normalized = self._normalize_bbox(
                BoundingBox(
                    x1=int(x),
                    y1=int(y),
                    x2=int(x + w),
                    y2=int(y + h),
                    score=0.65,
                ),
                image.shape,
            )
            if normalized is not None:
                detections.append(normalized)
        return detections
