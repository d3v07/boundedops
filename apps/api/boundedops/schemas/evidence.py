from typing import Literal

from pydantic import BaseModel, ConfigDict


class EvidenceItem(BaseModel):
    model_config = ConfigDict(frozen=True)

    agent_name: str
    evidence_type: Literal["log", "metric", "change", "query", "runbook"]
    source_tool: str
    claim: str
    supports: list[str]
    confidence: float
    payload: dict
