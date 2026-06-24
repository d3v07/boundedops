from boundedops.agents.base import Agent
from boundedops.agents.prompts import COMMANDER_PROMPT

CommanderAgent = Agent(
    role_name="incident_commander",
    model_role="fast",
    system_prompt=COMMANDER_PROMPT,
)
