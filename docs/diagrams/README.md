# Diagrams

- **Devpost architecture diagram (PNG)** — [boundedops-architecture-final.png](boundedops-architecture-final.png)
  is the recommended upload: a clean cloud/system diagram showing Qwen Cloud, Alibaba ECS, the
  Qwen-backed agent society, ARCL, Tool Broker, SQLite store, eval harness, approval gate, and blocked
  rollback.
- **Architecture diagram (SVG)** — [architecture.svg](architecture.svg) is the older hand-authored,
  white-background system diagram: Incident → ARCL contract → Orchestrator → the six agents, which
  *propose* every tool call to the Tool Broker choke point (the broker enforces the contract + budget
  and executes), then disagreement detection → Judge verdict → human approval gate → staged
  sandbox→production rollout, with the single-agent baseline + evaluation harness in a parallel lane
  and Qwen Cloud as the model provider.
- **Architecture diagram (Mermaid)** — the same control path also renders inline in
  [../architecture.md](../architecture.md) for GitHub.

## Operator-supplied screenshots (for the Alibaba Cloud proof)

Drop these here after deploying (referenced by [../ALIBABA_CLOUD_PROOF.md](../ALIBABA_CLOUD_PROOF.md)):

- `ecs-console.png` — the running ECS instance in the Alibaba Cloud console.
- `health-curl.png` — `curl http://<public-ip>/api/health` returning `{"status":"ok"}`.
