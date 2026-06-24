from pydantic import BaseModel, ConfigDict


class AgentClaim(BaseModel):
    model_config = ConfigDict(frozen=True)

    agent_name: str
    role: str
    claim: str
    confidence: float
    evidence_refs: list[str]
    tool_calls: list[str]
    hypothesis: str | None = None


class AgentOutput(BaseModel):
    model_config = ConfigDict(frozen=True)

    agent_name: str
    summary: str
    claims: list[AgentClaim]


class Verdict(BaseModel):
    model_config = ConfigDict(frozen=True)

    root_cause: str
    confidence: float
    safe_action: str
    rejected_hypotheses: list[str]
    requires_human_approval: bool
    risk_assessment: str
    evidence_refs: list[str] = []
