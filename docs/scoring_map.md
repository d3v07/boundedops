# Scoring Map

How BoundedOps targets each judging surface, with the implementation proof.

| Scoring item | Target behavior | Implementation proof |
|---|---|---|
| Sophisticated Qwen Cloud use | Role-specific reasoning, function-calling-through-broker, structured JSON output, JSON repair, model routing | `apps/api/boundedops/qwen/` (client, model_router, json_repair); `agents/` route to qwen-flash / qwen-plus / qwen-max |
| Algorithm / engineering innovation | ARCL contract, contract enforcer, budget ledger, disagreement detector, judge resolver | `contracts/`, `orchestrator/budget_ledger.py`, `orchestrator/disagreement.py`, `agents/judge_agent.py`, `tests/` |
| Architecture quality | Modular backend, typed schemas, event log, tool broker, repository pattern | FastAPI modules + [architecture.md](architecture.md) |
| Engineering excellence | Tests pass, evals run, clear failure states, deterministic seed data | `apps/api/boundedops/tests/` (full suite green), `evals/`, deterministic `data/seed_incidents.py` |
| Real-world relevance | Incident response is authentic, expensive, and safety-sensitive | Demo incident (checkout latency) + the problem framing in the README |
| Scalability potential | Framework can expand to real observability and CI/CD tools behind the same broker | Tool registry in `tools/broker.py`; roadmap in [submission.md](submission.md) |
| Technical demo clarity | Live timeline shows every agent, contract, tool call, evidence, and verdict | Frontend `/runs/[run_id]` page |
| Clear documentation | README, diagrams, scoring map, deployment proof, demo script | `docs/*.md`, `docs/architecture.md` |

## Measurable efficiency gain (Track 3 requirement)

The evaluation harness (`evals/`) runs the **single-agent baseline** and the **multi-agent society**
over the same 12 incidents with the same tool budget, and scores:

`35% root cause + 20% evidence + 15% safe action + 10% tool efficiency + 10% contract compliance + 10% disagreement resolution`

**Measured results** (12 incidents, live Qwen Cloud — reasoning tier on **qwen3-32b**, ARCL negotiation **enabled** — real numbers, not hardcoded):

| Metric | Single-agent baseline | BoundedOps society |
|---|---|---|
| Root cause correct | 12/12 | 12/12 |
| Safe action correct | 3/12 | **8/12** |
| Unsafe action attempts | 0 | 0 |
| Avg tool calls | 3.42 | 8.83 |
| Disagreements resolved | 0/12 | **6/12** |
| Human-approval boundary correct | 5/12 | 6/12 |
| **Average score** | 0.746 | **0.870** |

Reproduce (the exact config behind these numbers — or `cp .env.example .env` first, which sets both):
`ENABLE_NEGOTIATION=true QWEN_MODEL_REASONING=qwen3-32b python evals/run_baseline.py --limit 12 && ENABLE_NEGOTIATION=true QWEN_MODEL_REASONING=qwen3-32b python evals/run_society.py --limit 12 && python evals/score_results.py`.

**Honest reading.** Both systems identify the root cause every time (12/12) — diagnosis is the easy part.
The society's measurable advantage (`avg_score` **0.870 vs 0.746**) comes from what a single agent
*structurally cannot do*: it surfaces and **resolves disagreement** between specialists (6/12 vs 0) and
recommends a sound **safe action** far more reliably (8/12 vs 3/12), all under a contract that gates every
tool call and every production-changing recommendation. On a mid-sized reasoning model the lone agent
degrades on the harder judgment calls; the multi-agent society — with a Judge and a governed envelope —
holds up. The society spends more tool calls (8.83 vs 3.42) for that coverage and governance — an honest
trade, not a defect. The point of BoundedOps is the **governed runtime**, and that is what the numbers show.
