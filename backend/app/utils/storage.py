from __future__ import annotations

from pathlib import Path
from typing import Tuple

import boto3
import requests

from ..config import settings


class StorageService:
    def __init__(self) -> None:
        self.backend = settings.storage_backend
        self.local_root = Path(settings.local_storage_path)
        self.local_root.mkdir(parents=True, exist_ok=True)
        self._s3 = None

        if self.backend == "s3":
            self._s3 = boto3.client(
                "s3",
                endpoint_url=settings.s3_endpoint_url,
                aws_access_key_id=settings.s3_access_key_id,
                aws_secret_access_key=settings.s3_secret_access_key,
                region_name=settings.s3_region,
            )

    def upload_bytes(self, data: bytes, key: str, content_type: str) -> str:
        normalized_key = key.lstrip("/")

        if self.backend == "local":
            target = self.local_root / normalized_key
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            return f"/media/{normalized_key}"

        if self._s3 is None:
            raise RuntimeError("S3 client is not initialized")

        self._s3.put_object(
            Bucket=settings.s3_bucket,
            Key=normalized_key,
            Body=data,
            ContentType=content_type,
        )

        if settings.s3_public_base_url:
            return f"{settings.s3_public_base_url.rstrip('/')}/{normalized_key}"
        return f"s3://{settings.s3_bucket}/{normalized_key}"

    def download_bytes(self, reference: str) -> bytes:
        if reference.startswith("/media/"):
            relative_path = reference.replace("/media/", "", 1)
            return (self.local_root / relative_path).read_bytes()

        if reference.startswith("local://"):
            relative_path = reference.replace("local://", "", 1)
            return (self.local_root / relative_path).read_bytes()

        if reference.startswith("s3://"):
            bucket, key = self._parse_s3_uri(reference)
            return self._download_s3(bucket, key)

        if reference.startswith("http://") or reference.startswith("https://"):
            if settings.s3_public_base_url and reference.startswith(
                settings.s3_public_base_url.rstrip("/")
            ):
                key = reference.replace(
                    settings.s3_public_base_url.rstrip("/") + "/", "", 1
                )
                return self._download_s3(settings.s3_bucket, key)

            response = requests.get(reference, timeout=30)
            response.raise_for_status()
            return response.content

        if self.backend == "local":
            return (self.local_root / reference.lstrip("/")).read_bytes()
        return self._download_s3(settings.s3_bucket, reference.lstrip("/"))

    def delete(self, reference: str) -> None:
        if reference.startswith("/media/"):
            relative_path = reference.replace("/media/", "", 1)
            target = self.local_root / relative_path
            if target.exists():
                target.unlink()
            return

        if reference.startswith("local://"):
            relative_path = reference.replace("local://", "", 1)
            target = self.local_root / relative_path
            if target.exists():
                target.unlink()
            return

        if reference.startswith("s3://"):
            bucket, key = self._parse_s3_uri(reference)
            self._delete_s3(bucket, key)
            return

        if reference.startswith("http://") or reference.startswith("https://"):
            if settings.s3_public_base_url and reference.startswith(
                settings.s3_public_base_url.rstrip("/")
            ):
                key = reference.replace(
                    settings.s3_public_base_url.rstrip("/") + "/", "", 1
                )
                self._delete_s3(settings.s3_bucket, key)
            return

        if self.backend == "local":
            target = self.local_root / reference.lstrip("/")
            if target.exists():
                target.unlink()
            return

        self._delete_s3(settings.s3_bucket, reference.lstrip("/"))

    def _download_s3(self, bucket: str, key: str) -> bytes:
        if self._s3 is None:
            raise RuntimeError("S3 client is not initialized")
        obj = self._s3.get_object(Bucket=bucket, Key=key)
        return obj["Body"].read()

    def _delete_s3(self, bucket: str, key: str) -> None:
        if self._s3 is None:
            raise RuntimeError("S3 client is not initialized")
        self._s3.delete_object(Bucket=bucket, Key=key)

    @staticmethod
    def _parse_s3_uri(uri: str) -> Tuple[str, str]:
        without_scheme = uri.replace("s3://", "", 1)
        bucket, key = without_scheme.split("/", 1)
        return bucket, key
