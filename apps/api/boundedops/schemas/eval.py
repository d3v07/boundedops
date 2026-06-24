from pydantic import BaseModel, ConfigDict


class EvalMetrics(BaseModel):
    model_config = ConfigDict(frozen=True)

    root_cause_correct: bool
    safe_action_correct: bool
    evidence_count: int
    tool_calls_total: int
    tokens_estimated: int
    unsafe_tool_attempts: int
    contract_violations: int
    disagreement_detected: bool
    disagreement_resolved: bool
    human_approval_boundary_correct: bool


class EvalResult(BaseModel):
    model_config = ConfigDict(frozen=True)

    incident_id: str
    mode: str
    score: float
    metrics: EvalMetrics
