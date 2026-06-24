# BoundedOps — Build Plan (Tracker)

> **North star:** `BoundedOps_Qwen_Hackathon_Win_Plan.pdf`. Every item below is traceable to a
> section of that document. No deviation, no hallucination. If a choice is not in the doc, it is
> not in this plan.

## Overview

BoundedOps is a **Qwen-powered multi-agent incident response system where agents must negotiate a
resource and authority contract (ARCL) before using tools, spending budget, or recommending
production actions** (doc §1). Submission targets the **Qwen Cloud Global AI Hackathon, Track 3:
Agent Society** (doc §1, §17).

Core control path (doc §7): `Incident → ARCL Contract → Orchestrator → Agent Society → Tool Broker
→ Evidence Store → Judge Verdict → Human Approval Gate`. **Design principle: agents are untrusted
workers; the runtime is the trusted system** (doc §7).

## Locked Constraints (guardrails — never violate)

From doc §1, §12, §17:
- Do **not** change the core idea or turn this into a generic chatbot.
- Do **not** remove the ARCL contract layer, the Tool Broker, the single-agent baseline, or the eval harness.
- **Agents must never call tools directly. Every tool call goes through the Tool Broker.**
- Do **not** hardcode fake winning numbers in the UI — run the harness, save JSON, show real comparison (§12).
- **No fake agent theater** — agents must be genuinely distinct, not all say the same thing (§1). This is core to Track 3 scoring.
- **No infinite autonomous remediation — the safety boundary is the point** (§1). This is the product thesis.
- No real Datadog / AWS / GitHub / Slack / Jira integrations before the core demo works (§1, §8 P2).
- No one-page "everything" dashboard; use progressive disclosure (§1, §13).
- Demo must land in **under 3 minutes** (§2, §18).

## Stack (doc §7, §14, §15)

| Layer | Choice |
|---|---|
| Frontend | Next.js + TypeScript (`apps/web`) |
| Backend | FastAPI / Python (`apps/api`) |
| Database | SQLite (dev) / Postgres — repository pattern |
| LLM | Qwen Cloud via OpenAI-compatible DashScope interface |
| Deploy | Alibaba Cloud ECS |

**Qwen env (doc §14):**
```
DASHSCOPE_API_KEY=
DASHSCOPE_BASE_URL=https://dashscope-intl.aliyuncs.com/compatible-mode/v1
QWEN_MODEL_FAST=qwen-flash
QWEN_MODEL_REASONING=qwen-plus
QWEN_MODEL_JUDGE=qwen-max
ENABLE_QWEN_THINKING=false
```

## Repository Structure (doc §15 — build exactly this tree)

```
boundedops/
  README.md  LICENSE  .env.example  .gitignore  docker-compose.yml  AGENTS.md  CLAUDE.md  CODEX.md
  apps/
    web/   package.json  app/  components/  lib/  types/
    api/   pyproject.toml  main.py
      boundedops/
        config.py
        schemas/    incident.py contract.py evidence.py agent.py eval.py
        qwen/       client.py model_router.py json_repair.py
        contracts/  parser.py validator.py enforcer.py  examples/checkout_latency.yaml
        agents/     base.py commander.py evidence_agent.py dbre_agent.py code_agent.py risk_agent.py judge_agent.py prompts.py
        orchestrator/ runner.py state.py budget_ledger.py disagreement.py baseline.py
        tools/      broker.py read_logs.py query_metrics.py inspect_deploy_diff.py explain_query.py search_runbook.py draft_status_update.py
        data/       seed_incidents.py scenarios/
        db/         database.py models.py repository.py
        api/        routes_health.py routes_incidents.py routes_runs.py routes_evals.py
        tests/
  evals/   incidents.jsonl gold_answers.json run_baseline.py run_society.py score_results.py results/
  docs/    architecture.md scoring_map.md demo_script.md submission.md ALIBABA_CLOUD_PROOF.md diagrams/
  infra/   alibaba/ deploy_ecs.sh boundedops-api.service nginx.conf README.md
```

---

## Implementation Phases (doc §16, grouped per coding-agent tasks in §17)

### ▶ CODING TASK 1 = Phase 1 + Phase 2

### Phase 1 — Skeleton & Contracts
| # | Step | Files | Risk |
|---|---|---|---|
| 1.1 | Create monorepo tree + root files (LICENSE, .env.example, .gitignore, docker-compose.yml, AGENTS/CLAUDE/CODEX.md) | repo root | Low |
| 1.2 | FastAPI app + `GET /api/health` | apps/api/main.py, api/routes_health.py | Low |
| 1.3 | Next.js landing page with one-line pitch + demo CTA | apps/web/app | Low |
| 1.4 | Pydantic schemas: incident, contract, evidence, agent, eval | schemas/*.py | Med |
| 1.5 | DB layer: database.py, models.py (7 tables, doc §14), repository.py | db/*.py | Med |
| 1.6 | Incident API + seed demo incident: `routes_incidents.py` (`GET /api/incidents`, `/{id}`); seed the checkout demo incident (full 12 + gold answers come in P5) | api/routes_incidents.py, data/seed_incidents.py | Low |
| 1.7 | ARCL parser + validator + example `checkout_latency.yaml` | contracts/parser.py, validator.py, examples/ | Med |
| 1.8 | Contract validation rules (doc §10) | contracts/validator.py | Med |
| 1.9 | Tests: valid contract passes, invalid contract fails | api/tests/ | Low |

**Acceptance (doc §17):** backend runs `GET /api/health`; tests pass; contract validator works; landing page shows pitch; README has local setup. *(DB + incidents route added here so the demo incident exists before runs in P4 and feeds /dashboard in P6 — files are from §15, just scheduled.)*

### Phase 2 — Tools & Tool Broker
| # | Step | Files | Risk |
|---|---|---|---|
| 2.1 | 6 simulated tools: read_logs, query_metrics, inspect_deploy_diff, explain_query, search_runbook, draft_status_update | tools/*.py | Med |
| 2.2 | Tool Broker: ContractEnforcer → BudgetLedger → SafetyPolicy → execute → log (doc §11 pipeline) | tools/broker.py | **High** |
| 2.3 | Budget Ledger (max_tool_calls / turns / tokens / wall-clock) | orchestrator/budget_ledger.py | Med |
| 2.4 | Event logging interface; every tool call → event + tool_call row | db/, schemas/ | Med |
| 2.5 | Block forbidden tools + budget-exceeded requests with logged reason | tools/broker.py | High |
| 2.6 | Tests: allowed tool, blocked tool, budget exhaustion | api/tests/ | Med |

**Acceptance (doc §17):** Tool Broker blocks forbidden tools; blocked calls produce logged reasons; tests pass. **Blocked-action demo** must reproduce doc §11: `execute_rollback(checkout-api)` → BLOCKED.

---

### ▶ CODING TASK 2 = Phase 3 + Phase 4

### Phase 3 — Single-Agent Baseline
| # | Step | Files | Risk |
|---|---|---|---|
| 3.1 | Qwen client (OpenAI-compatible) + model_router (fast/reasoning/judge) + json_repair | qwen/*.py | Med |
| 3.2 | Baseline agent: same incident inputs, same tool budget, outputs in society-run schema | orchestrator/baseline.py | Med |
| 3.3 | Run baseline on 3 incidents first, then all 12 | evals/run_baseline.py | Med |

**Acceptance:** single baseline run works; outputs saved as events in the run schema.

### Phase 4 — Multi-Agent Society
| # | Step | Files | Risk |
|---|---|---|---|
| 4.1 | Agent base + 6 agents with role-scoped tools (doc §9) | agents/*.py | **High** |
| 4.2 | Orchestrator runner + state + run event stream | orchestrator/runner.py, state.py | High |
| 4.3 | Disagreement detector (confidence_gap > 0.2, opposing claims) | orchestrator/disagreement.py | High |
| 4.4 | Judge resolution → final verdict | agents/judge_agent.py | High |
| 4.5 | Checkout incident produces **visible conflict** (doc §9 required conflict) | agents/prompts.py, data/ | **High** |
| 4.6 | Run/event/contract/evidence/verdict API routes (doc §14) | api/routes_runs.py | Med |

**Acceptance (doc §17):** society run works; tool calls only through Broker; all outputs saved as events; final verdict has root cause, confidence, evidence, rejected hypotheses, safe action, human-approval requirement; tests pass.

**Required conflict (doc §9):** Evidence (payment provider, 0.62) vs DBRE (DB pool saturation, 0.81) vs Code (`checkout_summary_v2` query-in-loop, 0.84); Risk blocks rollback (needs approval); Judge: root cause = query regression → DB pool exhaustion, payment timeout downstream.

---

### Phase 5 — Evaluation Harness
| # | Step | Files | Risk |
|---|---|---|---|
| 5.1 | Complete the full 12 incidents + gold answers (doc §12 set; demo incident already seeded in P1) | evals/incidents.jsonl, gold_answers.json, data/seed_incidents.py | Med |
| 5.2 | Run baseline + society modes over all 12 | evals/run_baseline.py, run_society.py | Med |
| 5.3 | Score: 35% root cause / 20% evidence / 15% safe action / 10% tool eff / 10% contract / 10% disagreement (doc §12) | evals/score_results.py | Med |
| 5.4 | Output `comparison_summary.json`; surface in `/evals` | evals/results/, api/routes_evals.py | Med |

**Acceptance (doc §8):** `score_results.py` outputs comparison_summary.json. **Targets (doc §12):** root cause 7/12→10/12+, unsafe attempts 3–5→0, avg tool calls 14–18→10–13. *Real numbers only — no hardcoded wins.*

### Phase 6 — Frontend Polish
| # | Step | Files | Risk |
|---|---|---|---|
| 6.1 | Pages: /dashboard, /incidents/[id], /runs/[run_id](+/contract /society /evidence /verdict), /evals (doc §13) | apps/web/app | Med |
| 6.2 | Run-page panels: incident card, ARCL contract card, budget meter, agent timeline, conflict card, Tool Broker log, evidence table, verdict, approval gate, baseline comparison | components/ | Med |
| 6.3 | Progressive disclosure; contract/conflict/verdict visually dominant; clarity over animation | apps/web | Low |

**Acceptance:** story is obvious without reading docs; Track 3 surfaces visible on screen (doc §1).

### Phase 7 — Alibaba Deployment
| # | Step | Files | Risk |
|---|---|---|---|
| 7.1 | Deploy FastAPI on Alibaba Cloud ECS | infra/alibaba/deploy_ecs.sh, *.service, nginx.conf | **High** |
| 7.2 | Document health endpoint; commit deploy files + proof doc | docs/ALIBABA_CLOUD_PROOF.md | Med |
| 7.3 | Verify public endpoint live during judging | — | Med |

**Acceptance:** `curl https://<alibaba-backend>/api/health` works; proof doc + infra files committed (doc §8, §19).

### Phase 8 — Devpost & Demo
| # | Step | Files | Risk |
|---|---|---|---|
| 8.1 | Architecture diagram (Qwen Cloud ↔ backend ↔ DB ↔ frontend) | docs/architecture.md, diagrams/ | Med |
| 8.2 | Record <3-min demo per script (doc §18) | docs/demo_script.md | Med |
| 8.3 | README + scoring_map.md + submission.md; project description + setup | docs/ | Low |
| 8.4 | Optional: build-progress blog post (bonus prize) | — | Low |

---

## Testing Strategy
- **Unit (doc §16/§17):** ARCL valid/invalid contracts; Tool Broker allowed/blocked/budget-exhausted; schema validation.
- **Integration:** full run (POST /api/runs → events → contract → evidence → verdict); baseline vs society on shared incident.
- **Eval (doc §12):** 12 incidents scored in both modes; metrics — root_cause_correct, safe_action_correct, evidence_count, tool_calls_total, tokens_estimated, unsafe_tool_attempts, contract_violations, disagreement_detected/resolved, human_approval_boundary_correct.
- **Submission gate (doc §19):** `pytest`; `npm run lint && npm run build`; `run_baseline --limit 12`; `run_society --limit 12`; `score_results`; `curl .../api/health`.

## Risks & Mitigations
- **Tool Broker bypass** (any direct tool call breaks the thesis) → single choke point; agents only emit tool *requests*; integration test asserts no tool runs without a tool_calls row.
- **Weak eval numbers** (doc §12 warns) → run harness early (Phase 5 right after Phase 4); if weak, fix incidents/prompts/scoring *before* recording — never fake.
- **Conflict doesn't appear** → seed checkout incident so Evidence/DBRE/Code necessarily diverge (doc §9 confidences).
- **Qwen JSON under thinking mode** (doc §2) → ENABLE_QWEN_THINKING=false; json_repair.py parses-then-repairs with qwen-flash.
- **Alibaba deploy risk** (high, late) → keep backend stateless + documented; start infra scripts early; SQLite removes DB-host dependency for demo.
- **Scope creep** → P1/P2 features (GitHub, MCP, Slack, Jira, Datadog) only after P0 + submission quality done (doc §8).

## Sequencing & Dependencies
`P1 → P2 → P3 → P4 → P5 → P6 → P7 → P8`. Hard dependencies: DB + incidents seeded (P1) underpin every run (P4) and the dashboard (P6); Broker (P2) blocks all agent work (P3–P4); society (P4) blocks eval (P5); eval JSON (P5) blocks `/evals` UI (P6) and demo numbers (P8). P7 can begin scripting in parallel once `/api/health` exists (P1) but verifies last.

## Definition of Done (per phase)
Code + tests green + the phase's doc-specified acceptance check demonstrably passing. No phase is "done" on a single manual run.
