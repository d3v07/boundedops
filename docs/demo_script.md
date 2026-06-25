# Demo Video Script (under 3 minutes)

The story must land in 180 seconds. No slow onboarding — open on the incident.

| Time | On screen | Narration |
|---|---|---|
| 0:00–0:12 | Landing page, then the incident | "Production incidents are not just reasoning problems. They are authority, budget, evidence, and safety problems." |
| 0:12–0:30 | `/incidents/inc_checkout_001` — checkout latency spike | "BoundedOps starts with an incident: a checkout latency spike right after a deployment." |
| 0:30–0:48 | The ARCL contract card on the run page | "Before agents use any tool, they negotiate an ARCL contract: allowed tools, blocked tools, per-role budget, and which actions need human approval." |
| 0:48–1:10 | Agent timeline filling in | "The society divides the work — evidence, database, code, risk, and judge agents each investigate with limited authority." |
| 1:10–1:28 | Model-router view / agent cards showing tiers | "Each role is routed to a Qwen Cloud model by cost and difficulty: qwen-flash for fast triage on the Commander, Evidence, and Risk agents; qwen-plus for the DBRE and Code reasoning; qwen-max for the Judge's final verdict." |
| 1:28–1:48 | Conflict card with three hypotheses | "The agents disagree. One suspects the payment provider, one sees DB pool exhaustion, one finds a code diff. The Judge resolves the conflict — something a single agent has no second opinion to resolve." |
| 1:48–2:05 | Tool Broker log showing a blocked rollback | "Every tool call goes through the Tool Broker. It blocks an unsafe rollback, because production-changing actions require human approval." |
| 2:05–2:25 | Verdict card + approval gate | "Final verdict: an N+1 query exhausted the DB connection pool; the payment timeout was a downstream symptom. The safe action — disable the checkout_summary_v2 flag — waits at the human approval gate." |
| 2:25–2:42 | `/evals` comparison table | "Both systems diagnose the root cause every time — that's the easy part. The fix is where it splits: the lone agent froze, recommending no action on a third of incidents; the governed society resolved its specialists' disagreement and landed a concrete, reversible fix 8 of 12 versus the baseline's 3. On inc_002 it found the missing database index the lone agent missed and just said 'the DB is saturated.' Higher score (0.87 vs 0.75), zero unsafe — at a disclosed tool-call cost (qwen3-32b, negotiation on)." |
| 2:42–3:00 | Alibaba deploy artifacts: `deploy_ecs.sh`, systemd unit, then a `/api/health` response | "The backend runs on Alibaba Cloud — Qwen Cloud for every agent turn, and an ECS deploy via systemd and nginx. Here's the health endpoint responding." |

## Recording checklist

- Backend running with `DASHSCOPE_API_KEY` set (locally, or on the Alibaba ECS endpoint if deployed).
- `npm run dev` for the frontend, pointed at the backend via `NEXT_PUBLIC_API_BASE`.
- Pre-run the eval harness so `/evals` shows **real** numbers before recording. Do not narrate any
  specific figures until the canonical eval re-run is locked — the script deliberately leaves that as
  a placeholder so the video and the docs cite one identical metric set.
- Trigger the society run live on `inc_checkout_001` so the timeline, conflict, and verdict appear on camera.
- For the closing provenance beat: if the ECS instance is deployed, screen-record the live
  `curl http://[ECS_PUBLIC_IP]/api/health`. If it is not yet deployed, show the deploy artifacts
  (`infra/alibaba/deploy_ecs.sh`, the systemd unit) plus a local `curl http://localhost:8000/api/health`
  — never stage a fake instance, IP, or console screenshot.
- Keep it under 3:00. Judges are not required to watch beyond that.
