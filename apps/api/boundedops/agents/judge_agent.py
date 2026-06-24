from boundedops.agents.base import Agent
from boundedops.agents.prompts import JUDGE_PROMPT

JudgeAgent = Agent(
    role_name="judge_agent",
    model_role="judge",
    system_prompt=JUDGE_PROMPT,
)
