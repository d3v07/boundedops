# Submission — Qwen Cloud Global AI Hackathon, Track 3: Agent Society

## What BoundedOps is

A Qwen-powered multi-agent incident response system where agents must negotiate a **resource and
authority contract (ARCL)** before using tools, spending budget, or recommending production actions.
The thesis: the future of production AI operations is not fully autonomous agents acting freely — it
is **governed agent societies** that negotiate authority and budgets before acting.

## How it satisfies Track 3

| Requirement | Where |
|---|---|
| Multiple agents with distinct capabilities | Six role-scoped agents in `apps/api/boundedops/agents/` |
| Task division | Incident Commander assigns investigation work (`task_division` event) |
| Dialogue between agents | Ordered event stream; investigators read prior claims |
| Negotiation through a contract | ARCL contract generated, validated, and displayed before any tool runs |
| Disagreement and conflict resolution | Disagreement detector + Judge agent verdict |
| Measurable efficiency gain over single-agent baseline | `evals/` harness, baseline vs society, scored |
| Strong Qwen Cloud usage | `qwen/` client + model router (qwen-flash / qwen-plus / qwen-max) |
| Alibaba Cloud backend deployment readiness | `infra/alibaba/` + `docs/ALIBABA_CLOUD_PROOF.md` |
| Clear architecture and documentation | `docs/architecture.md`, this file, README |
| Production-style safety boundaries | Tool Broker + human-approval gate; unsafe actions blocked and logged |

## Submission checklist

| Item | Status target |
|---|---|
| Public GitHub repo | Repo named `boundedops`, MIT license, full setup docs |
| Qwen Cloud usage | Qwen client, model router, structured outputs, JSON repair |
| Alibaba Cloud deployment proof | Backend on ECS + `ALIBABA_CLOUD_PROOF.md` with code-file link |
| Architecture diagram | `docs/architecture.md` (Qwen Cloud ↔ backend ↔ DB ↔ frontend) |
| Demo video | Under 3 minutes — see `docs/demo_script.md` |
| Track selection | Track 3: Agent Society |
| Eval results | Baseline vs society JSON committed and shown in `/evals` |
| Documentation | README, `scoring_map.md`, `demo_script.md`, `ALIBABA_CLOUD_PROOF.md` |
| Optional blog | Build-progress post for bonus-prize eligibility |

## Do not submit until these pass

```bash
cd apps/api && uv run pytest
cd apps/web && npm run lint && npm run build
python evals/run_baseline.py --limit 12
python evals/run_society.py --limit 12
python evals/score_results.py
curl https://<alibaba-backend>/api/health
```

## Roadmap (scalability)

The Tool Broker exposes a registry interface, so real integrations (Datadog, GitHub, Slack, Jira,
cloud remediation) can be added behind the same contract enforcement and approval gate — without
giving agents direct authority. Those integrations are deliberately out of scope until the core
governed-runtime demo is solid (they are the P2 tier in the build plan).
