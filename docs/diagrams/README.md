# Diagrams

- **Architecture diagram** — lives in [../architecture.md](../architecture.md) as a Mermaid diagram
  (renders on GitHub). It shows Browser → Next.js → FastAPI (Alibaba ECS) → Orchestrator → ARCL /
  Tool Broker / Budget Ledger → Qwen Cloud + Evidence Store → Judge → Human Approval Gate.

## Operator-supplied screenshots (for the Alibaba Cloud proof)

Drop these here after deploying (referenced by [../ALIBABA_CLOUD_PROOF.md](../ALIBABA_CLOUD_PROOF.md)):

- `ecs-console.png` — the running ECS instance in the Alibaba Cloud console.
- `health-curl.png` — `curl http://<public-ip>/api/health` returning `{"status":"ok"}`.
