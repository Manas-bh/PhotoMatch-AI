from __future__ import annotations

import logging
import warnings

import cv2
import numpy as np

from .config import settings

logger = logging.getLogger(__name__)

warnings.filterwarnings(
    "ignore",
    message=r"`estimate` is deprecated since version 0\.26.*",
    category=FutureWarning,
    module=r"insightface\.utils\.face_align",
)


class EmbeddingModel:
    def __init__(self, embedding_size: int | None = None) -> None:
        self.embedding_size = embedding_size or settings.ai_embedding_size
        self._model = None
        self.init_error: str | None = None
        self._providers = settings.onnx_providers
        self._model_name = settings.ai_model_name

        try:
            from insightface import model_zoo

            model = model_zoo.get_model(self._model_name, providers=self._providers)
            model.prepare(ctx_id=0 if settings.uses_gpu else -1)
            self._model = model
            logger.info(
                "InsightFace embedding model initialized: name=%s providers=%s",
                self._model_name,
                self._providers,
            )
        except Exception as exc:
            self.init_error = str(exc)
            logger.warning(
                "InsightFace embedding unavailable; using deterministic fallback: %s",
                exc,
            )

    @property
    def using_fallback(self) -> bool:
        return self._model is None

    @property
    def mode(self) -> str:
        if self.using_fallback:
            return "deterministic-fallback"
        return f"insightface:{self._model_name}"

    def status(self) -> dict[str, str | bool | None]:
        return {
            "ready": True,
            "mode": self.mode,
            "detail": self.init_error,
        }

    def _normalize(self, embedding: np.ndarray) -> np.ndarray:
        embedding = embedding.astype(np.float32)
        norm = np.linalg.norm(embedding)
        if norm == 0:
            return embedding
        return embedding / norm

    def _fallback_embedding(self, face: np.ndarray) -> np.ndarray:
        gray = cv2.cvtColor(face, cv2.COLOR_BGR2GRAY)
        resized = cv2.resize(gray, (32, 16), interpolation=cv2.INTER_AREA)
        vector = resized.flatten().astype(np.float32)

        if vector.size < self.embedding_size:
            vector = np.pad(vector, (0, self.embedding_size - vector.size))
        elif vector.size > self.embedding_size:
            vector = vector[: self.embedding_size]

        return self._normalize(vector)

    def generate_embedding(self, face: np.ndarray) -> np.ndarray:
        if self._model is None:
            return self._fallback_embedding(face)

        resized = cv2.resize(face, (112, 112), interpolation=cv2.INTER_LINEAR)
        embedding = self._model.get_feat(resized).flatten()

        if embedding.size < self.embedding_size:
            embedding = np.pad(embedding, (0, self.embedding_size - embedding.size))
        elif embedding.size > self.embedding_size:
            embedding = embedding[: self.embedding_size]

        return self._normalize(embedding)
