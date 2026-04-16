from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .embedding_model import EmbeddingModel
from .face_detector import BoundingBox, FaceDetector


@dataclass
class EmbeddingResult:
    bbox: BoundingBox
    embedding: list[float]


class FacePipeline:
    def __init__(
        self, detector: FaceDetector, embedding_model: EmbeddingModel
    ) -> None:
        self.detector = detector
        self.embedding_model = embedding_model

    def process_image(self, image: np.ndarray) -> list[EmbeddingResult]:
        boxes = self.detector.detect_faces(image)
        results: list[EmbeddingResult] = []

        for box in boxes:
            face = image[box.y1 : box.y2, box.x1 : box.x2]
            if face.size == 0:
                continue

            embedding = self.embedding_model.generate_embedding(face)
            results.append(
                EmbeddingResult(bbox=box, embedding=embedding.astype(float).tolist())
            )

        return results
