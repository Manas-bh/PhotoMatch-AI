from __future__ import annotations

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class AISettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", case_sensitive=False
    )

    log_level: str = "INFO"
    ai_model_name: str = "buffalo_s"
    ai_embedding_size: int = 512
    ai_detector_size: int = 640
    ai_onnx_providers: str = Field(default="CPUExecutionProvider")

    @property
    def onnx_providers(self) -> list[str]:
        providers = [item.strip() for item in self.ai_onnx_providers.split(",") if item.strip()]
        return providers or ["CPUExecutionProvider"]

    @property
    def uses_gpu(self) -> bool:
        gpu_keywords = ("CUDA", "Tensorrt", "ROCM", "Dml")
        return any(any(keyword in provider for keyword in gpu_keywords) for provider in self.onnx_providers)


@lru_cache(maxsize=1)
def get_settings() -> AISettings:
    return AISettings()


settings = get_settings()