# Submission — Qwen Cloud Global AI Hackathon, Track 3: Agent Society

## What BoundedOps is

A Qwen-powered multi-agent incident response system where agents must negotiate a **resource and
authority contract (ARCL)** before using tools, spending budget, or recommending production actions.
The thesis: the future of production AI operations is not fully autonomous agents acting freely — it
is **governed agent societies** that negotiate authority and budgets before acting.

**Why it matters.** In incident response the diagnosis is the easy part — a single well-tooled agent
already finds the root cause every time (12/12 in our eval). The expensive failure is the *remediation*.
On 4 of 12 incidents the lone agent diagnosed the problem but recommended **no action** — it froze — and
punted on others ("draft a status update… manual intervention"), landing a sound, actionable safe fix only
**3/12**. The governed society — by surfacing and *resolving* its specialists' disagreement — recommended a
concrete, scoped, reversible fix **8/12**. Example (`inc_002`): the lone agent said *"the auth-service DB is
saturated"* and stopped; the society found the **missing index on `api_tokens.user_id`** and recommended
creating it. In production, the diagnosis doesn't close the incident — the safe action does, and the society
more than doubles the rate of getting it right.

## How it satisfies Track 3

| Requirement | Where |
|---|---|
| Multiple agents with distinct capabilities | Six role-scoped agents in `apps/api/boundedops/agents/` |
| Task division | Incident Commander assigns investigation work (`task_division` event) |
| Dialogue between agents | Investigators read prior claims; the Negotiator proposes contract amendments and the Arbiter rules on each with a written reason (`contracts/negotiation.py`) |
| Negotiation through a contract | **Real ARCL negotiation**: agents propose extra safe tools or a budget raise, a runtime arbiter + a deterministic safety floor grant/deny each, and the contract provably changes and is enforced — shown live on the Contract tab (`contracts/negotiation.py`) |
| Disagreement and conflict resolution | Disagreement detector + judge-adjudicated verdict (6/12 resolved vs baseline 0) |
| Measurable gain over single-agent baseline | n=12: **+0.12 avg score** (0.87 vs 0.75), **+5 sound safe-actions** (8 vs 3), **+6 resolved disagreements** (6 vs 0) — at a disclosed higher tool-call cost (8.8 vs 3.4): the society trades tool budget for governed quality + conflict resolution (`evals/`, `docs/scoring_map.md`) |
| Strong Qwen Cloud usage | `qwen/` client + 3-tier model router with per-model quota fallback (qwen-flash / qwen3-32b / qwen-max); every agent turn **and** negotiation step hits Qwen Cloud |
| Alibaba Cloud backend deployment readiness | `infra/alibaba/` + `docs/ALIBABA_CLOUD_PROOF.md` |
| Clear architecture and documentation | `README.md`, `docs/JUDGING_GUIDE.md`, `docs/architecture.md`, this file |
| Production-style safety boundaries | Tool Broker + human-approval gate; unsafe actions blocked and logged |

## Submission checklist

| Item | Status target |
|---|---|
| Public GitHub repo | Repo named `boundedops`, MIT license, full setup docs |
| Qwen Cloud usage | Qwen client, model router, structured outputs, JSON repair |
| Alibaba Cloud deployment proof | Backend on ECS + `ALIBABA_CLOUD_PROOF.md` with code-file link |
| Architecture diagram | `docs/diagrams/boundedops-architecture-final.png` (Qwen Cloud ↔ backend ↔ DB ↔ frontend) |
| Demo video | Under 3 minutes — see `docs/demo_script.md` |
| Track selection | Track 3: Agent Society |
| Eval results | Baseline vs society JSON committed and shown in `/evals` |
| Documentation | README, `scoring_map.md`, `demo_script.md`, `ALIBABA_CLOUD_PROOF.md` |
| Optional blog | Build-progress post for bonus-prize eligibility |

For the judging-criteria map, see [`docs/JUDGING_GUIDE.md`](JUDGING_GUIDE.md).

## Do not submit until these pass

```bash
cd apps/api && uv run pytest
cd apps/web && npm run lint && npm run build
ENABLE_NEGOTIATION=true QWEN_MODEL_REASONING=qwen3-32b python evals/run_baseline.py --limit 12
ENABLE_NEGOTIATION=true QWEN_MODEL_REASONING=qwen3-32b python evals/run_society.py --limit 12
python evals/score_results.py
curl https://<alibaba-backend>/api/health
```

## Roadmap (scalability)

The Tool Broker exposes a registry interface, so real integrations (Datadog, GitHub, Slack, Jira,
cloud remediation) can be added behind the same contract enforcement and approval gate — without
giving agents direct authority. Those integrations are deliberately out of scope until the core
governed-runtime demo is solid (they are the P2 tier in the build plan).
