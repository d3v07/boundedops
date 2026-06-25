import logging
from functools import lru_cache
from pathlib import Path

import structlog
from pydantic_settings import BaseSettings, SettingsConfigDict

# The .env lives at the repo root, but the backend runs from apps/api — load both locations so the
# key is found whether you run from the repo root or apps/api. Real env vars still take precedence
# (which is how the systemd EnvironmentFile injection works in production).
_ROOT_ENV = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", str(_ROOT_ENV)), extra="ignore", case_sensitive=False
    )

    dashscope_api_key: str = ""
    dashscope_base_url: str = "https://dashscope-intl.aliyuncs.com/compatible-mode/v1"
    qwen_model_fast: str = "qwen-flash"
    qwen_model_reasoning: str = "qwen-plus"
    qwen_model_judge: str = "qwen-max"
    # Extra fallback models appended to every tier's chain (comma-separated). Each model on the
    # DashScope intl endpoint has its own free token quota, so add as many as you like — paste ids
    # straight from the Model Studio console. Unknown ids simply error and are skipped.
    qwen_fallback_models: str = ""
    enable_qwen_thinking: bool = False
    # When true, the society runs a real ARCL negotiation phase (agents propose contract amendments,
    # a runtime arbiter grants/denies) before investigating. Off by default. Env: ENABLE_NEGOTIATION
    enable_negotiation: bool = False
    database_url: str = "sqlite:///./boundedops.db"
    log_level: str = "INFO"
    # Comma-separated allowed CORS origins. Env: BOUNDEDOPS_ALLOWED_ORIGINS
    boundedops_allowed_origins: str = "http://localhost:3000"

    @property
    def allowed_origins(self) -> list[str]:
        return [o.strip() for o in self.boundedops_allowed_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


def configure_logging() -> None:
    level = getattr(logging, get_settings().log_level.upper(), logging.INFO)
    logging.basicConfig(format="%(message)s", level=level)
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.JSONRenderer(),
        ],
        wrapper_class=structlog.make_filtering_bound_logger(level),
        cache_logger_on_first_use=True,
    )


def get_logger(name: str | None = None):
    return structlog.get_logger(name)
