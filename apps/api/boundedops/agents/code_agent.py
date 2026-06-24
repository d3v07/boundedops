from boundedops.agents.base import Agent
from boundedops.agents.prompts import CODE_PROMPT

CodeAgent = Agent(
    role_name="code_agent",
    model_role="reasoning",
    system_prompt=CODE_PROMPT,
)
