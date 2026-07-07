# BoundedOps Judging Guide

This file maps BoundedOps directly to the Qwen Cloud Global AI Hackathon judging criteria. It is meant
to be read by a human judge or by automated repository analysis.

For a condensed criterion-by-criterion scorecard, see [`RUBRIC_SCORECARD.md`](RUBRIC_SCORECARD.md).

## Project fit

**Track:** Track 3 — Agent Society

**One-line thesis:** BoundedOps is a Qwen-backed incident-response agent society where agents must
negotiate an ARCL resource-and-authority contract before using tools, spending budget, or recommending
production action.

**Core invariant:** agents are Qwen-backed workers, but the trusted runtime owns authority. The runtime
enforces ARCL, routes all tools through the Tool Broker, logs all attempts, compares against a
single-agent baseline, and gates production actions behind human approval.

## Stage One: required API/theme viability

| Requirement | Evidence |
|---|---|
| Uses Qwen Cloud APIs | `apps/api/boundedops/qwen/client.py`, `apps/api/boundedops/qwen/model_router.py` |
| Fits Agent Society track | Six role-scoped Qwen-backed agents in `apps/api/boundedops/agents/` |
| Demonstrates task division | Orchestrator and Commander flow in `apps/api/boundedops/orchestrator/runner.py` |
| Demonstrates agent dialogue | Shared claims and event trace emitted by the society runner |
| Demonstrates negotiation | Real ARCL amendment proposal and grant/deny loop in `apps/api/boundedops/contracts/negotiation.py` |
| Demonstrates conflict resolution | `apps/api/boundedops/orchestrator/disagreement.py` and `apps/api/boundedops/agents/judge_agent.py` |
| Demonstrates measurable gain | `evals/` and `evals/results/comparison_summary.json` |

## Stage Two judging criteria

### 1. Innovation & AI Creativity (30%)

BoundedOps uses Qwen Cloud as more than a text generator. Qwen powers a governed multi-agent runtime:

- **Role-specific Qwen agent society:** Commander, Evidence, DBRE, Code, Risk, and Judge are separate
  reasoning roles with different responsibilities and tool grants.
- **Qwen-backed model router:** `apps/api/boundedops/qwen/model_router.py` routes fast, reasoning, and
  judge tasks across Qwen model tiers and fallbacks.
- **Structured Qwen outputs:** `apps/api/boundedops/qwen/json_repair.py` repairs and extracts structured
  JSON outputs from model responses.
- **Real ARCL negotiation:** `apps/api/boundedops/contracts/negotiation.py` uses a Negotiator and Arbiter
  path to request, judge, apply, and validate contract amendments.
- **Deterministic safety floor around LLM decisions:** even if a model grants an unsafe request, the
  runtime blocks production-changing tools and over-budget amendments.
- **Judge conflict resolution:** disagreement is detected and resolved into a safe action and approval
  boundary, rather than letting one agent silently decide.

Most agent demos optimize for autonomous action. BoundedOps instead treats autonomy as a risk surface
and makes authority explicit, negotiable, enforceable, and measurable.

### 2. Technical Depth & Engineering (30%)

Key implementation components:

| Component | Path | Engineering role |
|---|---|---|
| ARCL parser/validator/enforcer | `apps/api/boundedops/contracts/` | Defines and validates allowed tools, blocked tools, per-role grants, budgets, and authority limits. |
| Tool Broker | `apps/api/boundedops/tools/broker.py` | The single choke point. Agents never call tools directly. |
| Budget Ledger | `apps/api/boundedops/orchestrator/budget_ledger.py` | Tracks tool calls, turns, and budget limits during a run. |
| Disagreement detector | `apps/api/boundedops/orchestrator/disagreement.py` | Detects opposing hypotheses and confidence gaps. |
| Society runner | `apps/api/boundedops/orchestrator/runner.py` | Drives contract creation, negotiation, investigation, evidence gathering, judging, and persistence. |
| Single-agent baseline | `apps/api/boundedops/orchestrator/baseline.py` | Control arm for evaluation. |
| Scoring engine | `apps/api/boundedops/orchestrator/scoring.py` | Scores root cause, evidence, safe action, efficiency, contract compliance, and disagreement resolution. |
| Persistence layer | `apps/api/boundedops/db/` | Stores incidents, runs, contracts, events, evidence, tool calls, approvals, rollout, and eval results. |
| Tests | `apps/api/boundedops/tests/` | Covers contracts, broker behavior, negotiation, disagreement, budget, API routes, evals, and Qwen client behavior. |

The architecture intentionally separates untrusted model output from trusted runtime authority:

```text
Qwen-backed agent proposal
  -> ARCL Contract Enforcer
  -> Budget Ledger
  -> Safety Policy
  -> Tool Broker execution
  -> Evidence/tool-call log
  -> Judge verdict
  -> Human approval gate
```

### 3. Problem Value & Impact (25%)

Incident response is a realistic domain where the cost of a bad recommendation is high. A generic agent
can diagnose a problem and still recommend a dangerous broad rollback. BoundedOps addresses the harder
production question: **who is allowed to act, with what tools, under what budget, and with which human
approval boundary?**

The demo incident shows a checkout latency spike where the society can identify a safer scoped action
while broad rollback authority is blocked by contract and broker enforcement.

The project is also extensible: real observability, ticketing, source-control, CI/CD, and cloud
remediation tools can be added behind the same Tool Broker registry without granting agents direct
production authority.

### 4. Presentation & Documentation (15%)

Judges can inspect the project through:

- README quick links and setup instructions: `README.md`
- System architecture: `docs/architecture.md`
- Devpost architecture diagram: `docs/diagrams/boundedops-architecture-final.png`
- Scoring evidence: `docs/scoring_map.md`
- Demo script: `docs/demo_script.md`
- Submission narrative: `docs/submission.md`
- Alibaba Cloud deployment proof: `docs/ALIBABA_CLOUD_PROOF.md`
- Alibaba ECS deploy script: `infra/alibaba/deploy_ecs.sh`

## Locked evaluation results

Canonical results in `evals/results/comparison_summary.json`:

| Metric | Single-agent baseline | Governed society |
|---|---:|---:|
| Incidents | 12 | 12 |
| Average score | 0.746 | **0.870** |
| Root cause correct | 12/12 | 12/12 |
| Safe action correct | 3/12 | **8/12** |
| Disagreements resolved | 0/12 | **6/12** |
| Unsafe action attempts | 0 | 0 |
| Average tool calls | 3.42 | 8.83 |

Interpretation: both systems diagnose well; the society wins on the harder remediation behavior. It
spends more tool calls, but gets substantially more sound safe actions and resolves conflicts the
baseline cannot represent.

Reproduce:

```bash
cd apps/api
ENABLE_NEGOTIATION=true QWEN_MODEL_REASONING=qwen3-32b uv run python ../../evals/run_baseline.py --limit 12
ENABLE_NEGOTIATION=true QWEN_MODEL_REASONING=qwen3-32b uv run python ../../evals/run_society.py --limit 12
uv run python ../../evals/score_results.py
```

## Alibaba Cloud proof

Live endpoint:

```bash
curl http://47.85.30.140/api/health
# {"status":"ok","service":"boundedops"}
```

Proof files:

- `infra/alibaba/deploy_ecs.sh`
- `infra/alibaba/boundedops-api.service`
- `infra/alibaba/nginx.conf`
- `docs/ALIBABA_CLOUD_PROOF.md`
- `docs/diagrams/alibaba-cloud-deployment-proof.png`

## What BoundedOps deliberately does not claim

- It does not grant agents direct production authority.
- It does not hide the tool-call cost of the society; the eval reports it.
- It does not claim real Datadog/GitHub/Jira production integrations yet; current evidence tools are
  controlled demo tools behind the same broker interface.
- It does not hardcode benchmark numbers into the runner; published numbers come from
  `evals/results/*.json` and the scoring harness.
