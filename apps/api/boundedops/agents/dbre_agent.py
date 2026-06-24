from boundedops.agents.base import Agent
from boundedops.agents.prompts import DBRE_PROMPT

DbreAgent = Agent(
    role_name="dbre_agent",
    model_role="reasoning",
    system_prompt=DBRE_PROMPT,
)
