from __future__ import annotations

from typing import Any
from uuid import uuid4

from qdrant_client import QdrantClient
from qdrant_client.http import models as qdrant_models

from ..config import settings


class VectorService:
    def __init__(self) -> None:
        api_key = settings.qdrant_api_key
        client_kwargs = {"url": settings.qdrant_url}
        if api_key is not None:
            normalized_api_key = api_key.strip()
            if normalized_api_key:
                client_kwargs["api_key"] = normalized_api_key

        self._client = QdrantClient(**client_kwargs)
        self._collection = settings.qdrant_collection
        self._ensure_collection()

    def _ensure_collection(self) -> None:
        collections = self._client.get_collections().collections
        exists = any(collection.name == self._collection for collection in collections)
        if exists:
            return
        self._client.create_collection(
            collection_name=self._collection,
            vectors_config=qdrant_models.VectorParams(
                size=settings.qdrant_vector_size,
                distance=qdrant_models.Distance.COSINE,
            ),
        )

    def insert_embedding(self, vector: list[float], payload: dict) -> None:
        point_id = payload.get("embedding_id") or str(uuid4())
        point = qdrant_models.PointStruct(id=point_id, vector=vector, payload=payload)
        self._client.upsert(collection_name=self._collection, points=[point], wait=True)

    def delete_embeddings(self, point_ids: list[str]) -> None:
        if not point_ids:
            return
        self._client.delete(
            collection_name=self._collection,
            points_selector=qdrant_models.PointIdsList(points=point_ids),
            wait=True,
        )

    def get_vectors(self, point_ids: list[str]) -> list[qdrant_models.Record]:
        if not point_ids:
            return []
        return self._client.retrieve(
            collection_name=self._collection,
            ids=point_ids,
            with_vectors=True,
            with_payload=True,
        )

    def set_person_for_embeddings(self, point_ids: list[str], person_id: str) -> None:
        if not point_ids:
            return
        self._client.set_payload(
            collection_name=self._collection,
            payload={"person_id": person_id},
            points=point_ids,
            wait=True,
        )

    def search_similar(
        self,
        vector: list[float],
        limit: int,
        event_id: str | None = None,
        include_vectors: bool = False,
    ) -> list[dict[str, Any]]:
        query_filter = None
        if event_id is not None:
            query_filter = qdrant_models.Filter(
                must=[
                    qdrant_models.FieldCondition(
                        key="event_id",
                        match=qdrant_models.MatchValue(value=event_id),
                    )
                ]
            )

        points = self._client.search(
            collection_name=self._collection,
            query_vector=vector,
            limit=limit,
            with_payload=True,
            with_vectors=include_vectors,
            query_filter=query_filter,
        )
        return [
            {
                "id": result.id,
                "score": result.score,
                "payload": result.payload or {},
                "vector": result.vector if include_vectors else None,
            }
            for result in points
        ]
