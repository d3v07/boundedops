# BoundedOps Architecture

BoundedOps is not an LLM wrapper. It is a **governed agent runtime**: agents are untrusted workers,
and the runtime is the trusted system that enforces a negotiated contract before any tool runs, any
budget is spent, or any production action is recommended.

## Control path

```
Incident → ARCL Contract → Orchestrator → Agent Society → Tool Broker → Evidence Store → Judge Verdict → Human Approval Gate
```

## System diagram

The Devpost-ready architecture diagram lives at
[diagrams/boundedops-architecture-final.png](diagrams/boundedops-architecture-final.png). It shows the
public frontend, Alibaba Cloud ECS backend, Qwen Cloud / DashScope model provider, Qwen-backed agent
society, ARCL contract layer, Tool Broker choke point, SQLite run/eval store, approval gate, and
baseline evaluation harness. A simpler hand-authored SVG also lives at
[diagrams/architecture.svg](diagrams/architecture.svg).

```mermaid
flowchart TD
    UI[Browser / Demo UI] --> WEB[Next.js Frontend]
    WEB -->|REST| API[FastAPI Backend on Alibaba Cloud ECS]
    API --> ORCH[Agent Orchestrator]
    ORCH --> ARCL[ARCL Contract Engine]
    ORCH --> SOC[Agent Society:<br/>Commander, Evidence, DBRE, Code, Risk, Judge]
    SOC -->|propose tool call| BROKER[Tool Broker]
    ARCL -->|enforce| BROKER
    LEDGER[Budget Ledger] -->|enforce| BROKER
    BROKER -->|execute if allowed| TOOLS[Simulated Tools:<br/>logs, metrics, deploy diff, query, runbook]
    BROKER -->|log every call| STORE[(Evidence Store<br/>SQLite / Postgres)]
    SOC -->|reason| QWEN[Qwen Cloud<br/>qwen-flash / qwen-plus / qwen-max]
    SOC --> JUDGE[Judge Verdict]
    JUDGE --> GATE[Human Approval Gate]
    STORE --> WEB

    classDef trust fill:#0f1117,stroke:#22d3ee,color:#e6edf3;
    classDef qwen fill:#0f1117,stroke:#10b981,color:#e6edf3;
    class ARCL,BROKER,LEDGER,GATE trust;
    class QWEN qwen;
```

**Every tool call is contract-checked and logged.** Agents never invoke tools directly.

## Components

| Component | Path | Responsibility |
|---|---|---|
| ARCL Contract Engine | `apps/api/boundedops/contracts/` | Parse, validate, and enforce the Agent Resource Contract Language: per-role tool grants, budgets, blocked tools, human-approval boundaries. |
| Tool Broker | `apps/api/boundedops/tools/broker.py` | The single choke point. Pipeline: `ContractEnforcer → BudgetLedger → SafetyPolicy → execute → log`. Blocks forbidden, over-budget, and production-changing calls; logs every attempt. |
| Budget Ledger | `apps/api/boundedops/orchestrator/budget_ledger.py` | Runtime accounting of tool calls, agent turns, tokens, and wall-clock against the contract budget. |
| Agent Society | `apps/api/boundedops/agents/` | Six role-scoped agents (commander, evidence, dbre, code, risk, judge), each reasoning on a Qwen model and proposing tool calls through the broker. |
| Orchestrator | `apps/api/boundedops/orchestrator/runner.py` | Drives contract → task division → investigation → disagreement detection → risk → judge verdict, emitting an ordered event stream. |
| Disagreement Detector | `apps/api/boundedops/orchestrator/disagreement.py` | Fires on opposing hypotheses (primary) and confidence gap (corroborating). |
| Single-Agent Baseline | `apps/api/boundedops/orchestrator/baseline.py` | Same incident, same budget, one agent — the control the society is measured against. |
| Qwen Client | `apps/api/boundedops/qwen/` | OpenAI-compatible DashScope client + model router (fast/reasoning/judge) + JSON repair. |
| Evidence Store | `apps/api/boundedops/db/` | Incidents, runs, contracts, events, evidence, tool calls, eval results (SQLite dev / Postgres prod, repository pattern). |
| Evaluation Harness | `evals/` + `apps/api/boundedops/orchestrator/scoring.py` | Runs baseline vs society over 12 incidents and scores measurable efficiency gain. |

## Runtime path

```
User Browser
  → Next.js Frontend
  → FastAPI Backend on Alibaba Cloud ECS
  → Agent Orchestrator
  → ARCL Contract Engine
  → Qwen Cloud Models
  → Tool Broker
  → Simulated Observability Tools
  → Evidence Store
  → Judge Verdict
  → Human Approval Gate
```

## Design principle

Agents are untrusted workers. The runtime is the trusted system. This is the technical spine of the
project: the contract, the broker, the budget ledger, and the approval gate are all enforced by the
runtime, not by agent goodwill.
