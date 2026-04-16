from __future__ import annotations

from typing import Literal

import cv2
import numpy as np
from fastapi import FastAPI, File, HTTPException, Response, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from .embedding_model import EmbeddingModel
from .face_detector import BoundingBox, FaceDetector
from .pipeline import FacePipeline


class BoundingBoxResponse(BaseModel):
    x1: int
    y1: int
    x2: int
    y2: int
    score: float


class DetectResponse(BaseModel):
    boxes: list[BoundingBoxResponse]


class EmbeddingResponse(BaseModel):
    embedding: list[float]


class ProcessResultResponse(BaseModel):
    bbox: BoundingBoxResponse
    embedding: list[float]


class ProcessResponse(BaseModel):
    results: list[ProcessResultResponse]


class ComponentHealthResponse(BaseModel):
    ready: bool
    mode: str
    detail: str | None = None


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    service: str
    ready: bool
    detector: ComponentHealthResponse
    embedding: ComponentHealthResponse


app = FastAPI(title="FaceFind AI Service", version="1.0.0")
face_detector = FaceDetector()
embedding_model = EmbeddingModel()
pipeline = FacePipeline(face_detector, embedding_model)


def _decode_payload(payload: bytes) -> np.ndarray:
    array = np.frombuffer(payload, dtype=np.uint8)
    image = cv2.imdecode(array, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("Cannot decode image")
    return image


def _build_health_response() -> HealthResponse:
    detector_status = ComponentHealthResponse.model_validate(face_detector.status())
    embedding_status = ComponentHealthResponse.model_validate(embedding_model.status())
    ready = detector_status.ready and embedding_status.ready
    return HealthResponse(
        status="ok" if ready else "degraded",
        service="ai_service",
        ready=ready,
        detector=detector_status,
        embedding=embedding_status,
    )


async def _decode_upload(file: UploadFile) -> np.ndarray:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    payload = await file.read()
    if not payload:
        raise HTTPException(status_code=400, detail="Uploaded image is empty")

    try:
        image = await run_in_threadpool(_decode_payload, payload)
    except ValueError:
        raise HTTPException(status_code=400, detail="Cannot decode image")
    return image


def _to_bbox_response(box: BoundingBox) -> BoundingBoxResponse:
    return BoundingBoxResponse(
        x1=box.x1, y1=box.y1, x2=box.x2, y2=box.y2, score=box.score
    )


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return _build_health_response()


@app.get("/ready", response_model=HealthResponse)
def ready(response: Response) -> HealthResponse:
    payload = _build_health_response()
    if not payload.ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return payload


@app.post("/detect-faces", response_model=DetectResponse)
async def detect_faces(file: UploadFile = File(...)) -> DetectResponse:
    image = await _decode_upload(file)
    boxes = await run_in_threadpool(face_detector.detect_faces, image)
    return DetectResponse(boxes=[_to_bbox_response(box) for box in boxes])


@app.post("/generate-embedding", response_model=EmbeddingResponse)
async def generate_embedding(file: UploadFile = File(...)) -> EmbeddingResponse:
    image = await _decode_upload(file)
    embedding = await run_in_threadpool(embedding_model.generate_embedding, image)
    return EmbeddingResponse(embedding=embedding.astype(float).tolist())


@app.post("/process-image", response_model=ProcessResponse)
async def process_image(file: UploadFile = File(...)) -> ProcessResponse:
    image = await _decode_upload(file)
    results = await run_in_threadpool(pipeline.process_image, image)
    return ProcessResponse(
        results=[
            ProcessResultResponse(
                bbox=_to_bbox_response(result.bbox),
                embedding=result.embedding,
            )
            for result in results
        ]
    )
