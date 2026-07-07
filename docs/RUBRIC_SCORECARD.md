# Hackathon Rubric Scorecard

This scorecard maps BoundedOps to the Qwen Cloud Global AI Hackathon criteria using implementation
evidence in the repository. It avoids aspirational claims: every item below points to source code,
evaluation artifacts, deployment proof, or demo assets.

## Summary

BoundedOps is strongest when judged as a **governed Qwen agent runtime**, not as a generic incident
chatbot. The novelty is the runtime contract:

```text
Qwen-backed agent society
  -> ARCL contract negotiation
  -> Tool Broker enforcement
  -> evidence + tool-call ledger
  -> Judge verdict
  -> human approval and sandbox gate
  -> baseline-vs-society evaluation
```

The key scoring signal is that the society does not merely diagnose incidents. It resolves specialist
disagreement into safer remediation while preserving production authority boundaries.

## 1. Innovation & AI Creativity — 30%

### Sophisticated use of Qwen Cloud APIs

| Evidence | Why it matters |
|---|---|
| `apps/api/boundedops/qwen/client.py` | Central DashScope/Qwen client used by agents and negotiation paths. |
| `apps/api/boundedops/qwen/model_router.py` | Role-aware model routing with fast/reasoning/judge tiers and fallback chains. |
| `apps/api/boundedops/qwen/json_repair.py` | Structured output recovery so Qwen responses can safely feed runtime decisions. |
| `apps/api/boundedops/agents/` | Six Qwen-backed role agents, each with distinct responsibility and authority. |
| `apps/api/boundedops/contracts/negotiation.py` | Qwen-backed Negotiator and Arbiter decisions over ARCL amendments. |

BoundedOps uses Qwen for:

- agent investigation and role-specific reasoning
- structured JSON claims and tool proposals
- contract negotiation proposals
- Arbiter grant/deny reasoning
- Judge conflict resolution and final verdicts
- baseline and society benchmark runs

### Algorithm / engineering innovation

| Custom component | Path | What is novel |
|---|---|---|
| ARCL contract layer | `apps/api/boundedops/contracts/` | A resource-and-authority contract that defines per-role tools, blocked tools, budgets, and human-approval boundaries before agents act. |
| Negotiation protocol | `apps/api/boundedops/contracts/negotiation.py` | Agents can request safe amendments; the runtime can grant/deny and re-validate the contract. |
| Deterministic safety floor | `apps/api/boundedops/contracts/negotiation.py` | Production-changing, blocked, unknown, or over-budget requests are denied before LLM discretion can matter. |
| Tool Broker | `apps/api/boundedops/tools/broker.py` | A mandatory broker that turns agent tool use into enforceable requests with logs for allowed and blocked attempts. |
| Budget Ledger | `apps/api/boundedops/orchestrator/budget_ledger.py` | Tracks runtime resource consumption instead of trusting agent self-reporting. |
| Disagreement detector | `apps/api/boundedops/orchestrator/disagreement.py` | Makes conflict between specialists explicit so the Judge can resolve it. |
| Scoring harness | `apps/api/boundedops/orchestrator/scoring.py`, `evals/` | Measures society vs baseline on the same incidents with the same rubric. |

### Why this should score strongly

This is not “one LLM with tools.” It is a custom governance runtime where Qwen-backed agents are
untrusted workers and the system enforces resource, budget, and production authority.

## 2. Technical Depth & Engineering — 30%

### Architecture quality

| Area | Evidence |
|---|---|
| Modular backend | `apps/api/boundedops/agents/`, `contracts/`, `orchestrator/`, `tools/`, `qwen/`, `db/` |
| Clear control plane | `docs/architecture.md`, `docs/diagrams/boundedops-architecture-final.png` |
| Explicit trust boundary | `apps/api/boundedops/tools/broker.py`, `apps/api/boundedops/contracts/enforcer.py` |
| Persistence model | `apps/api/boundedops/db/models.py` |
| Frontend traceability | `apps/web/app/runs/[run_id]/`, `apps/web/components/` |
| Deployment boundary | `infra/alibaba/deploy_ecs.sh`, `infra/alibaba/nginx.conf`, `infra/alibaba/boundedops-api.service` |

### Engineering excellence

| Signal | Evidence |
|---|---|
| Non-trivial runtime logic | ARCL parser/validator/enforcer, negotiation, broker, budget ledger, disagreement detection, scoring. |
| Error handling | Qwen fallback chain, JSON repair, broker-level tool error capture, API 404 handling, eval fallback to canonical JSON. |
| Safety by construction | Production-changing tools are blocked by broker and require human approval. |
| Test coverage | `apps/api/boundedops/tests/` covers contract enforcement, broker behavior, negotiation, budget, disagreement, approval, eval API, Qwen client, runs, tools, scoring, and integration paths. Verified locally: `255 passed`. |
| Honest metrics | `evals/results/*.json` stores measured benchmark outputs, including higher tool-call cost. |

### Tech stack sophistication

- FastAPI backend with repository persistence and typed schemas.
- Next.js frontend with run theater, contract transcript, society trace, evidence, verdict, and eval views.
- Qwen Cloud / DashScope model client and router.
- SQLite-backed local/eval persistence with a path toward Postgres-style repository replacement.
- Alibaba Cloud ECS deployment through nginx and systemd.
- Evaluation harness with single-agent baseline and governed society comparison.

## 3. Problem Value & Impact — 25%

### Real-world relevance

Incident response is an authentic production pain point: the cost of unsafe remediation can exceed the
cost of diagnosis. BoundedOps targets the operational question that generic agents often ignore:

```text
Who is allowed to use which tools, spend what budget, and recommend which production actions?
```

The checkout latency demo shows why this matters:

- symptoms point to latency, DB pool exhaustion, timeouts, and recent deployment
- specialists can disagree over cause and remediation
- broad rollback is production-changing and must not be auto-executed
- the system recommends a scoped safe action while preserving human approval

### Scalability potential

The Tool Broker exposes a registry boundary, so real production integrations can be added behind the
same contract enforcement model:

- observability: Datadog, Prometheus, CloudWatch-style metrics
- source control: GitHub deploy diffs and rollback proposals
- incident workflows: Slack, Jira, PagerDuty-style status actions
- cloud remediation: traffic shifts, restarts, rollbacks, database changes

The project intentionally keeps demo tools controlled, but the architecture is productizable because
the governance boundary is independent of the tool implementation.

## 4. Presentation & Documentation — 15%

| Presentation requirement | Evidence |
|---|---|
| Technical demo clarity | `docs/demo_script.md`, live run theater in `apps/web/app/runs/[run_id]/` |
| Key logic visualized | `docs/diagrams/boundedops-architecture-final.png`, Contract/Society/Evidence/Verdict tabs |
| Clear architecture docs | `docs/architecture.md`, `docs/JUDGING_GUIDE.md`, this scorecard |
| Deployment proof | `docs/ALIBABA_CLOUD_PROOF.md`, `docs/diagrams/alibaba-cloud-deployment-proof.png` |
| Reproducible benchmark | `evals/`, `evals/results/comparison_summary.json`, README commands |

## Measured outcome

Canonical locked benchmark, Qwen reasoning tier `qwen3-32b`, negotiation enabled:

| Metric | Single-agent baseline | Governed society |
|---|---:|---:|
| Incidents | 12 | 12 |
| Average score | 0.746 | **0.870** |
| Root cause correct | 12/12 | 12/12 |
| Safe action correct | 3/12 | **8/12** |
| Disagreements resolved | 0/12 | **6/12** |
| Unsafe action attempts | 0 | 0 |
| Average tool calls | 3.42 | 8.83 |

The honest tradeoff is that the governed society spends more tool calls. The measurable gain is that it
lands many more safe actions and resolves conflicts the baseline cannot represent.

## Fast judge path

Read these in order:

1. `README.md`
2. `docs/JUDGING_GUIDE.md`
3. `docs/diagrams/boundedops-architecture-final.png`
4. `docs/scoring_map.md`
5. `evals/results/comparison_summary.json`
6. `apps/api/boundedops/tools/broker.py`
7. `apps/api/boundedops/contracts/negotiation.py`
8. `infra/alibaba/deploy_ecs.sh`

## Important honesty notes

- BoundedOps does not claim agents have direct production authority.
- BoundedOps does not hide that the society costs more tool calls than the baseline.
- Current evidence tools are controlled demo tools; real observability and cloud tools should be added
  behind the same broker boundary.
- Benchmark numbers are stored in `evals/results/*.json` and produced by the eval harness.
