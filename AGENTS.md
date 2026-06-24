You are building BoundedOps.

BoundedOps is a Qwen-powered multi-agent incident response system where agents must negotiate a
resource and authority contract before using tools, spending budget, or recommending production
actions.

This project is for the Qwen Cloud Global AI Hackathon, Track 3: Agent Society.

The system must demonstrate:
1. Multiple agents with distinct capabilities.
2. Task division.
3. Dialogue between agents.
4. Negotiation through an ARCL contract.
5. Disagreement and conflict resolution.
6. Measurable efficiency gain over a single-agent baseline.
7. Strong Qwen Cloud usage.
8. Alibaba Cloud backend deployment readiness.
9. Clear architecture and documentation.
10. Production-style safety boundaries.

Do not change the core idea.
Do not turn this into a generic chatbot.
Do not remove the ARCL contract layer.
Do not remove the Tool Broker.
Do not remove the single-agent baseline.
Do not remove the evaluation harness.
Agents must never call tools directly. Every tool call must go through Tool Broker.
