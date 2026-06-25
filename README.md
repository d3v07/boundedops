# BoundedOps

**Qwen-powered multi-agent incident response where agents must negotiate a resource and authority
contract (ARCL) before using tools, spending budget, or recommending production actions.**

Qwen Cloud Global AI Hackathon — **Track 3: Agent Society**.

## Why

Modern incident response is not only a reasoning problem; it is a control problem. A normal AI agent
can hallucinate confidence or recommend unsafe remediation. BoundedOps makes authority boundaries
visible and enforceable: **agents are untrusted workers, the runtime is the trusted system.**

Control path:

```
Incident → ARCL Contract → Orchestrator → Agent Society → Tool Broker → Evidence Store → Judge Verdict → Human Approval Gate
```

## Monorepo layout

| Path | Purpose |
|---|---|
| `apps/api` | FastAPI backend: ARCL engine, Tool Broker, agent society, orchestrator |
| `apps/web` | Next.js frontend: incident review dashboard |
| `evals` | Baseline vs. society evaluation harness |
| `docs` | Architecture, scoring map, demo script, deployment proof |
| `infra/alibaba` | Alibaba Cloud ECS deployment files |

## How it works

1. An incident arrives. BoundedOps generates and validates an **ARCL contract** — allowed tools,
   blocked tools, per-role budgets, and which actions need human approval — before any agent acts.
2. The **Incident Commander** divides the investigation. Specialist agents (Evidence, DBRE, Code)
   gather evidence — but only by *proposing* tool calls that the **Tool Broker** executes after
   checking the contract, the budget ledger, and the safety policy. Agents never touch tools directly.
3. The agents **disagree** (payment provider vs. DB pool vs. a code diff). The **Risk** agent blocks
   unsafe remediation; the **Judge** resolves the conflict into a verdict with a human-approval gate.
4. An **evaluation harness** proves the society beats a single-agent baseline on the same incidents.

See [docs/architecture.md](docs/architecture.md) for the full control path, and
[docs/diagrams/architecture.svg](docs/diagrams/architecture.svg) for the system diagram.

## Agent society

| Agent | Qwen model | Allowed tools | Output |
|---|---|---|---|
| Incident Commander | qwen-flash | search_runbook | Task plan, role assignment |
| Evidence | qwen-flash | read_logs, query_metrics | Evidence + confidence |
| DBRE | qwen-plus | query_metrics, explain_query | DB hypothesis |
| Code | qwen-plus | inspect_deploy_diff | Code-change hypothesis |
| Risk | qwen-flash | _none_ | Risk + approval boundary |
| Judge | qwen-max | _none_ | Root cause, safe action, verdict |

## Evaluation

```bash
python evals/run_baseline.py --limit 12
python evals/run_society.py --limit 12
python evals/score_results.py     # writes evals/results/comparison_summary.json
```

Scoring: 35% root cause · 20% evidence · 15% safe action · 10% tool efficiency · 10% contract
compliance · 10% disagreement resolution. Numbers are produced by running the harness — never
hardcoded.

**What the harness shows (live Qwen):** diagnosis is the easy part — both systems find the root cause
12/12. The expensive failure is the *remediation*: on 4 of 12 incidents the lone agent diagnosed the
problem but recommended **no action** (it froze), landing a sound, actionable safe fix only **3/12**. The
governed society — by surfacing and **resolving disagreement** the baseline structurally cannot —
recommended a concrete, reversible fix **8/12**, scoring higher overall (0.87 vs 0.75) under a contract
that governs every tool call and gates every production action. That governance costs **more** tool calls
(8.8 vs 3.4); that is the honest trade. The win is *the actionable safe fix, not the diagnosis* — and the
society more than doubles it.

> **Canonical numbers** (n=12, reasoning tier **qwen3-32b**, ARCL negotiation **on**): root cause
> **12/12 each**; average score **0.87 society vs 0.75 baseline**; safe action **8/12 vs 3/12**;
> disagreements resolved **6 vs 0**; unsafe actions **0 vs 0**; tool calls **8.8 society vs 3.4
> baseline**. Full table in [docs/scoring_map.md](docs/scoring_map.md).

## Documentation

- [Architecture](docs/architecture.md) ([diagram](docs/diagrams/architecture.svg)) ·
  [Scoring map](docs/scoring_map.md) · [Demo script](docs/demo_script.md) ·
  [Submission](docs/submission.md) · [Alibaba Cloud proof](docs/ALIBABA_CLOUD_PROOF.md)

## Local setup

### Backend (Python 3.12+)

```bash
cd apps/api
uv venv --python 3.12
uv pip install -e ".[dev]"
uv run uvicorn main:app --reload --port 8000
curl http://localhost:8000/api/health
```

### Tests

```bash
cd apps/api
uv run pytest
```

### Frontend (Node 18+)

```bash
cd apps/web
npm install
npm run dev   # http://localhost:3000
```

### Environment

Copy `.env.example` to `.env` and set `DASHSCOPE_API_KEY` (Qwen Cloud / Alibaba Cloud Model Studio).
The example enables ARCL contract negotiation (`ENABLE_NEGOTIATION=true`) and pins the reasoning tier to
`qwen3-32b` — the exact configuration behind the published benchmark — so the live demo and the numbers
above reproduce out of the box. (The code default is negotiation-off; the deployment env turns it on.)

### Reproduce the benchmark

```bash
cd apps/api
ENABLE_NEGOTIATION=true QWEN_MODEL_REASONING=qwen3-32b uv run python ../../evals/run_baseline.py --limit 12
ENABLE_NEGOTIATION=true QWEN_MODEL_REASONING=qwen3-32b uv run python ../../evals/run_society.py --limit 12
uv run python ../../evals/score_results.py   # -> evals/results/comparison_summary.json
```

## License

MIT — see [LICENSE](LICENSE).
