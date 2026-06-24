from boundedops.agents.base import Agent
from boundedops.agents.prompts import RISK_PROMPT

RiskAgent = Agent(
    role_name="risk_agent",
    model_role="fast",
    system_prompt=RISK_PROMPT,
)
