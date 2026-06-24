from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class LogLine(BaseModel):
    model_config = ConfigDict(frozen=True)

    ts: str
    level: str
    message: str


class MetricSeries(BaseModel):
    model_config = ConfigDict(frozen=True)

    before: float
    after: float
    anomaly: bool
    series: list[float]


class Deploy(BaseModel):
    model_config = ConfigDict(frozen=True)

    deploy_id: str
    service: str
    ts: str
    changed_files: list[str]
    risky_snippets: list[str]
    feature_flags: list[str]
    minutes_before_alert: int


class QueryPlan(BaseModel):
    model_config = ConfigDict(frozen=True)

    plan: str
    estimated_rows: int
    indexes_used: list[str]
    indexes_missed: list[str]
    in_loop: bool


class World(BaseModel):
    model_config = ConfigDict(frozen=True)

    symptoms: list[str]
    logs: dict[str, list[LogLine]]
    metrics: dict[str, dict[str, MetricSeries]]
    deploys: list[Deploy]
    queries: dict[str, QueryPlan]
    runbook: dict[str, dict]


class IncidentSummary(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    title: str
    severity: str
    service: str


class Incident(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    title: str
    severity: str
    service: str
    payload: World
    gold_root_cause: str
    gold_safe_action: str
    created_at: Optional[datetime] = None
