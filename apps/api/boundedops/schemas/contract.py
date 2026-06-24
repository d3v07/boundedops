from pydantic import BaseModel, ConfigDict


class Budget(BaseModel):
    model_config = ConfigDict(frozen=True)

    max_tool_calls: int
    max_agent_turns: int
    max_tokens_estimate: int
    max_wall_clock_seconds: int


class AgentRole(BaseModel):
    model_config = ConfigDict(frozen=True)

    max_turns: int
    allowed_tools: list[str]


class EvidenceRequirements(BaseModel):
    model_config = ConfigDict(frozen=True)

    minimum_evidence_items: int
    require_metric_evidence: bool
    require_log_evidence: bool
    require_change_evidence: bool


class DisagreementPolicy(BaseModel):
    model_config = ConfigDict(frozen=True)

    trigger_if_confidence_gap_above: float
    require_judge_resolution: bool
    require_opposing_claims: bool


class Contract(BaseModel):
    model_config = ConfigDict(frozen=True)

    version: str
    goal: str
    incident_id: str
    budget: Budget
    allowed_tools: list[str]
    blocked_tools: list[str]
    human_approval_required_for: list[str]
    agent_roles: dict[str, AgentRole]
    evidence_requirements: EvidenceRequirements
    disagreement_policy: DisagreementPolicy
    success_criteria: list[str]
