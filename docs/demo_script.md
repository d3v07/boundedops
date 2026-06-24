# Demo Video Script (under 3 minutes)

The story must land in 180 seconds. No slow onboarding — open on the incident.

| Time | On screen | Narration |
|---|---|---|
| 0:00–0:15 | Landing page, then the incident | "Production incidents are not just reasoning problems. They are authority, budget, evidence, and safety problems." |
| 0:15–0:35 | `/incidents/inc_checkout_001` — checkout latency spike | "BoundedOps starts with an incident: a checkout latency spike right after a deployment." |
| 0:35–0:55 | The ARCL contract card on the run page | "Before agents use any tool, they negotiate an ARCL resource contract: allowed tools, blocked tools, budget, and human-approval boundaries." |
| 0:55–1:30 | Agent timeline filling in | "The agent society divides the work — evidence, database, code, risk, and judge agents each investigate with limited authority." |
| 1:30–1:55 | Conflict card with three hypotheses | "The agents disagree. One suspects the payment provider, one sees DB pool exhaustion, one finds a code diff. The judge resolves the conflict." |
| 1:55–2:20 | Tool Broker log showing a blocked rollback | "The Tool Broker blocks an unsafe rollback, because production-changing actions require human approval." |
| 2:20–2:40 | Verdict card + approval gate | "Final verdict: an N+1 query exhausted the DB connection pool; the payment timeout was a downstream symptom. The safe action is to disable the checkout_summary_v2 flag." |
| 2:40–3:00 | `/evals` comparison table | "And the benchmark: BoundedOps beats the single-agent baseline on root-cause accuracy, unsafe-action attempts, evidence quality, and average tool calls." |

## Recording checklist

- Backend running (locally or on the Alibaba ECS endpoint) with `DASHSCOPE_API_KEY` set.
- `npm run dev` for the frontend, pointed at the backend via `NEXT_PUBLIC_API_BASE`.
- Pre-run the eval harness so `/evals` shows **real** numbers before recording.
- Trigger the society run live on `inc_checkout_001` so the timeline, conflict, and verdict appear on camera.
- Keep it under 3:00. Judges are not required to watch beyond that.
