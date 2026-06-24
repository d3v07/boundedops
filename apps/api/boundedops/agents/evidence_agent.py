from boundedops.agents.base import Agent
from boundedops.agents.prompts import EVIDENCE_PROMPT

EvidenceAgent = Agent(
    role_name="evidence_agent",
    model_role="fast",
    system_prompt=EVIDENCE_PROMPT,
)
