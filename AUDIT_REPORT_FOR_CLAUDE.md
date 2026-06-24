# BoundedOps Audit Report for Claude

Generated: June 24, 2026  
Scope: read-only audit of backend, frontend, design, product flow, docs, deployment readiness, and Qwen Cloud Global AI Hackathon fit.

## Official Judging Context

Source: https://qwencloud-hackathon.devpost.com/

Track 3: Agent Society expects a multi-agent collaboration system with distinct agent capabilities, task division, dialogue, negotiation, disagreement/conflict resolution, and measurable efficiency gain over a single-agent baseline.

Submission requirements include a public source repo with instructions and license, proof that the backend is deployed on Alibaba Cloud, architecture diagram, approximately 3-minute public video, text description, and selected track.

Judging weights are Technical Depth & Engineering 30%, Innovation & AI Creativity 30%, Problem Value & Impact 25%, and Presentation & Documentation 15%.

## Executive Verdict

BoundedOps has a strong hackathon concept and a mostly coherent backend shape: multi-agent incident response, ARCL contracts, a Tool Broker, Qwen model routing, a baseline runner, and an evaluation harness are all present.

It is not submission-ready yet. The largest risks are credibility and production-readiness: production frontend serving fails, benchmark claims contradict each other, Alibaba Cloud proof is still placeholder text, the approval gate is unauthenticated, and the current ARCL "negotiation" is static contract templating rather than real negotiation.

## What Is Working

- Backend tests pass: `cd apps/api && uv run pytest` returned `203 passed`.
- Frontend lint passes: `cd apps/web && npm run lint` returned no ESLint warnings/errors.
- Frontend build passes: `cd apps/web && npm run build` completed successfully.
- Agents do not appear to call tools directly in the production runner path; agent tool requests go through `ToolBroker` in `apps/api/boundedops/agents/base.py`.
- The app has the right core hackathon pieces: society runner, baseline runner, ARCL contract layer, Tool Broker, evaluation harness, docs, and Alibaba deployment scaffolding.

## P0 Blockers

### 1. Production frontend serving is broken

`next build` succeeds, but `next start` returned `500 Internal Server Error` for `/`, `/dashboard`, `/incidents/inc_checkout_001`, `/runs/run_c7c64202578b`, `/runs/run_c7c64202578b/society`, and `/evals`.

Runtime error observed:

```text
Cannot find module './vendor-chunks/motion-dom.js'
```

The built folder `apps/web/.next/server/vendor-chunks` contained `@swc.js` and `next.js`, but no `motion-dom.js`.

Why it matters: a judge or deployment cannot rely on a build that only works in dev mode. This directly undermines production readiness.

Fix:
- Reproduce from a clean state: stop servers, remove `apps/web/.next`, reinstall dependencies if needed, rebuild, and run `next start`.
- Add CI smoke tests that start the production server and fetch `/`, `/dashboard`, `/evals`, and a known run route.
- Do not treat `next build` alone as sufficient verification.

### 2. Alibaba Cloud deployment proof is still a template

Evidence:
- `docs/ALIBABA_CLOUD_PROOF.md:24` still says "Fill in after deploying".
- `docs/ALIBABA_CLOUD_PROOF.md:29` uses `cn-hangzhou / i-xxxxxxxx`.
- `docs/ALIBABA_CLOUD_PROOF.md:30` uses `http://<your-ecs-public-ip>`.
- `docs/ALIBABA_CLOUD_PROOF.md:43` through `:46` has unchecked verification boxes.
- `docs/diagrams/` contains only `README.md`, no deployment screenshots.

Why it matters: the Devpost requirements explicitly ask for proof that the backend is deployed on Alibaba Cloud.

Fix:
- Deploy the backend to Alibaba ECS.
- Replace all placeholders with real region, instance ID, public endpoint, and health-check output.
- Add screenshots: ECS instance page, `systemctl status boundedops-api`, and live `/api/health`.
- Link the proof from README and Devpost submission.

### 3. The human approval boundary is unauthenticated

Evidence:
- `apps/api/main.py:27` enables permissive CORS with `allow_origins=["*"]`.
- `apps/api/boundedops/api/routes_runs.py:125` creates runs anonymously.
- `apps/api/boundedops/api/routes_runs.py:193` accepts approvals anonymously.
- `apps/api/boundedops/api/routes_runs.py:231` accepts rollout requests anonymously.
- `apps/api/boundedops/api/routes_evals.py:103` triggers evals anonymously.

Why it matters: the project claims production-style safety boundaries, but any caller can approve actions, trigger rollout, or spend Qwen budget.

Fix:
- Add authentication and role checks to all write endpoints.
- Record approver identity and decision provenance.
- Restrict CORS to the deployed frontend origin.
- Add tests that anonymous approval, rollout, run creation, and eval execution are rejected.

### 4. Benchmark claims are inconsistent and overclaimed

Evidence:
- Landing hardcodes `0.88 vs 0.81`, `11/12` disagreements, and `0` unsafe society actions in `apps/web/components/landing/EfficiencyStrip.tsx:21`.
- Landing hardcodes baseline unsafe attempts as `3` in `apps/web/components/landing/EfficiencyProof.tsx:29`.
- Demo script says BoundedOps beats baseline on root-cause accuracy, unsafe-action attempts, evidence quality, and average tool calls in `docs/demo_script.md:14`.
- Committed results show root cause tied `12/12`, unsafe attempts `0` for both, and baseline uses fewer tool calls in `evals/results/comparison_summary.json`.
- Local `GET /api/evals/latest` returned a third set of numbers on June 24, 2026.

Why it matters: Track 3 depends on measurable efficiency gain over a baseline. Contradictory metrics make the benchmark look untrustworthy.

Fix:
- Pick one canonical submission dataset.
- Drive landing, `/evals`, README, demo script, and Devpost text from the same artifact or API.
- Rewrite the claim honestly: BoundedOps preserves root-cause accuracy, improves governed score and conflict handling, but uses more tool calls.

### 5. Baseline definition contradicts itself

Evidence:
- UI says baseline is `1 agent · no contract` in `apps/web/app/incidents/[id]/page.tsx:171`.
- Run page says no contract negotiation happened in `apps/web/app/runs/[run_id]/page.tsx:343`.
- Backend baseline still constructs a baseline contract and Tool Broker in `apps/api/boundedops/orchestrator/baseline.py:46`.

Why it matters: judges need to understand the control condition. Right now it is unclear whether the baseline is "single agent without governance" or "single agent under the same governance envelope."

Fix:
- Either relabel baseline everywhere as "single agent under the same governance envelope", or implement and clearly score a true no-contract baseline.

## P1 High-Risk Issues

### 1. ARCL negotiation is static templating

Evidence:
- `apps/api/boundedops/contracts/templates.py:9` builds every incident contract from one canonical template.
- `apps/api/boundedops/contracts/templates.py:12` says every incident gets the same governance envelope.
- `apps/api/boundedops/orchestrator/runner.py:63` emits `contract_negotiated` without a preceding negotiation phase.

Why it matters: Track 3 specifically emphasizes dialogue and negotiation. The current app displays a negotiation event, but the contract is not actually negotiated.

Fix:
- Add a pre-investigation contract phase.
- Let agents request additional tools, budget, or role authority.
- Let the trusted runtime accept/reject requests with reasons.
- Persist negotiation transcript events.

### 2. Disagreement resolution metric is inflated

Evidence:
- `apps/api/boundedops/orchestrator/runner.py:115` sets `disagreement_resolved=dis.detected`.
- `apps/api/boundedops/orchestrator/scoring.py:98` gives full disagreement credit when detected and resolved are true.
- `apps/web/app/runs/[run_id]/page.tsx:302` labels `disagreement_detected` as "Disagreement resolved".

Why it matters: the app can claim conflict resolution even when it only detected a conflict.

Fix:
- Derive `disagreement_resolved` from explicit judge output or convergence criteria.
- Show detected and resolved as separate UI fields.
- Add a negative test where disagreement is detected but not resolved.

### 3. Token and wall-clock budgets do not gate model calls

Evidence:
- `apps/api/boundedops/agents/base.py:94` gates each loop only on `can_take_turn()`.
- `apps/api/boundedops/agents/base.py:100` calls Qwen after that limited check.
- `apps/api/boundedops/orchestrator/budget_ledger.py:72` checks only turn count in `can_take_turn()`.
- Token and wall-clock exhaustion are enforced in `can_make_tool_call()`, not before model calls.

Why it matters: the project claims agents must negotiate budget before spending budget, but Qwen token spend can continue after token/time limits are exhausted.

Fix:
- Add a unified `can_continue()` or expand `can_take_turn()` to include token and wall-clock limits.
- Gate before every model completion.
- Add tests for token and time budget exhaustion before the next Qwen call.

### 4. Runtime contract validation is not enforced

Evidence:
- `apps/api/boundedops/api/routes_runs.py:98` builds and stores a contract without calling `assert_valid()`.
- `apps/api/boundedops/contracts/validator.py:53` defines `assert_valid()`, but runtime paths do not call it.

Fix:
- Validate contracts before persisting and before starting runs/evals.
- Fail the run early with a clear error if validation fails.

### 5. Approval and rollout state machine is incomplete

Evidence:
- `apps/api/boundedops/api/routes_runs.py:132` creates a run with status `running`.
- `apps/api/boundedops/api/routes_runs.py:193` accepts approval if the run merely exists.
- `apps/api/boundedops/api/routes_runs.py:231` allows rollout based on current verdict payload and sandbox ordering, not completed-run status.
- `apps/api/boundedops/api/routes_runs.py:216` uses a deterministic rollout simulation.

Fix:
- Require `run.status == "completed"` and a non-null final verdict before approval or rollout.
- Return `409` for in-progress runs.
- Clearly label rollout as simulation unless real sandbox deployment is implemented.

### 6. Qwen and Alibaba proof is visually weak

The video script spends almost all time on incident flow and benchmark framing, but not enough time on Qwen model routing or Alibaba deployment proof.

Fix:
- Add a short demo segment showing Qwen role routing, for example `qwen-flash`, `qwen-plus`, and `qwen-max`.
- Add a visible deployment/provenance panel or docs link showing Alibaba ECS health proof.

## Frontend, Design, and Flow Issues

### Strengths

- Desktop landing page has a polished operational feel.
- The app exposes the right conceptual surfaces: dashboard, incident launcher, run detail, contract, society trace, evidence, verdict, and evals.
- The visual direction is mostly appropriate for an incident-response product.

### Issues

- `/` is an 8-section marketing/demo page instead of the operational surface. `apps/web/app/page.tsx:15`; the logo points back to `/` in `apps/web/components/Nav.tsx:24`.
- Main landing CTA hardcodes one run: `apps/web/components/landing/Hero.tsx:63` points to `/runs/run_c7c64202578b/society`.
- Mobile dashboard truncates important incident context. `apps/web/app/dashboard/page.tsx:100` and `:129` use `truncate`; `:103` and `:132` hide service names under `sm`.
- Core operational routes are client-only and first paint as skeletons, which makes demos feel fragile. Example: `apps/web/app/dashboard/page.tsx:1`; data fetch begins around `:175`.
- Landing ARCL/Broker visuals use tool names that do not match the real registry. Replace illustrative names like `query_db_replica` and `read_k8s_status` with real tools from `apps/api/boundedops/tools/broker.py` and `apps/api/boundedops/contracts/examples/checkout_latency.yaml`.
- The frontend default API base is `http://localhost:8000` in `apps/web/lib/api.ts:17`, but the verified local backend was on `8001`; `8000` returned a non-BoundedOps 404 in this environment.

## Backend and Deployment Issues

- Auth is the largest backend gap.
- CORS is fully open.
- Budget enforcement is incomplete for model calls.
- Contract validation is not enforced at runtime.
- Rollout is a deterministic simulation, but UI/docs can make it feel production-real.
- `infra/alibaba/boundedops-api.service:8` runs as `User=root` even though the comment says production should use an unprivileged user.
- `infra/alibaba/deploy_ecs.sh:12` still uses `https://github.com/your-org/boundedops.git`.
- Nginx config listens on HTTP only; TLS/security hardening is still a note, not an implemented production posture.

## Recommended Fix Order

1. Fix production serving first: clean `.next`, rebuild, run `next start`, and smoke-test all judge routes.
2. Complete Alibaba deployment proof with real endpoint, screenshots, and health output.
3. Add auth/RBAC and approver identity for all write endpoints.
4. Choose one canonical eval dataset and remove contradictory metric claims.
5. Clarify or reimplement the baseline so UI, docs, and backend agree.
6. Implement real ARCL negotiation events before investigation.
7. Fix disagreement detection vs resolution in metrics and UI.
8. Enforce token/wall-clock budget before every model call.
9. Validate contracts on run/eval start.
10. Tighten approval/rollout state transitions.
11. Improve mobile dashboard layout and remove hardcoded demo route IDs.
12. Export a static architecture diagram image and add it to README, Devpost, and the video.

## Verification Performed

- `cd apps/api && uv run pytest` passed: `203 passed`.
- `cd apps/web && npm run lint` passed.
- `cd apps/web && npm run build` passed.
- `next start` runtime check failed with missing `motion-dom` vendor chunk.
- Browser checks were performed on desktop and mobile-sized viewports.
- `GET /api/health` succeeded on `127.0.0.1:8001`.
- `GET /api/health` on `127.0.0.1:8000` returned a non-BoundedOps `404` in this environment.

## Bottom Line

Do not change the core idea. The core idea is good and aligned with Track 3. The next work should make the implementation and evidence match the claim: real contract negotiation, honest benchmark reporting, authenticated approval boundaries, working production server, and concrete Alibaba/Qwen proof.
