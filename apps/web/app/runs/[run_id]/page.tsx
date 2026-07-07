"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import {
  getRun,
  getRunEvents,
  getRunContract,
  getRunEvidence,
  getRunVerdict,
  getIncident,
} from "@/lib/api";
import type {
  Run,
  RunEvent,
  EvidenceItem,
  Verdict,
  ContractBudget,
  ContractNegotiatedPayload,
  DisagreementPayload,
  Incident,
} from "@/types";
import {
  PageHeader,
  Tabs,
  StatusBadge,
  MetricRow,
  Timeline,
  VerdictSummary,
  Section,
  LoadingState,
  ErrorState,
} from "@/components";
import { IncidentTrace } from "@/components/IncidentTrace";
import { ApprovalGate } from "@/components/ApprovalGate";
import { RolloutPanel } from "@/components/RolloutPanel";
import { isRunNotFoundError, RunNotFoundState } from "@/components/RunNotFoundState";

// ── Payload narrowers ────────────────────────────────────────────────────────

function asContractPayload(p: Record<string, unknown>): ContractNegotiatedPayload | null {
  if (
    Array.isArray(p.allowed_tools) &&
    Array.isArray(p.blocked_tools) &&
    Array.isArray(p.human_approval_required_for) &&
    p.budget
  ) {
    return p as unknown as ContractNegotiatedPayload;
  }
  return null;
}

function asDisagreementPayload(p: Record<string, unknown>): DisagreementPayload | null {
  if (typeof p.detected === "boolean") return p as unknown as DisagreementPayload;
  return null;
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function RunPage() {
  const params = useParams<{ run_id: string }>();
  const runId = params.run_id;

  const [run, setRun] = useState<Run | null>(null);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [, setContract] = useState<ContractNegotiatedPayload | null>(null);
  const [, setEvidence] = useState<EvidenceItem[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [contractBudget, setContractBudget] = useState<ContractBudget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const incidentFetched = useRef(false);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  // One-shot refetch of run after an approval decision
  const refetchRun = useCallback(() => {
    getRun(runId).then(setRun).catch(() => null);
  }, [runId]);

  const fetchAll = useCallback(async () => {
    try {
      const [r, evs] = await Promise.all([getRun(runId), getRunEvents(runId)]);
      setRun(r);
      setEvents(evs);

      // Fetch incident once after run loads
      if (!incidentFetched.current && r.incident_id) {
        incidentFetched.current = true;
        getIncident(r.incident_id).then(setIncident).catch(() => null);
      }

      // Extract contract from events
      const contractEvent = evs.find((e) => e.event_type === "contract_negotiated");
      if (contractEvent) {
        const cp = asContractPayload(contractEvent.payload);
        if (cp) {
          setContract(cp);
          setContractBudget(cp.budget);
        }
      }

      if (r.status === "completed" || r.status === "failed") {
        stopPolling();
        // Fetch final data
        const [ev, vd] = await Promise.all([
          getRunEvidence(runId).catch(() => [] as EvidenceItem[]),
          getRunVerdict(runId).catch(() => null),
        ]);
        setEvidence(ev);
        if (vd) setVerdict(vd);

        // Also try contract endpoint if not found in events
        if (!contractBudget) {
          const c = await getRunContract(runId).catch(() => null);
          if (c) setContractBudget(c.budget);
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to load run";
      setError(msg);
      stopPolling();
    }
  }, [runId, stopPolling, contractBudget]);

  useEffect(() => {
    fetchAll();
    pollRef.current = setInterval(fetchAll, 1000);
    return stopPolling;
  }, [fetchAll, stopPolling]);

  // Derive disagreement from events
  const disagreementEvent = events.find((e) => e.event_type === "disagreement");
  const disagreement = disagreementEvent
    ? asDisagreementPayload(disagreementEvent.payload)
    : null;

  // Derive hypotheses from agent_claim events (one per agent — last wins)
  const hypothesesMap = new Map<string, { agent: string; hypothesis: string; confidence: number }>();
  for (const e of events) {
    if (e.event_type === "agent_claim") {
      hypothesesMap.set(e.agent_name, {
        agent: e.agent_name,
        hypothesis: String(e.payload.hypothesis ?? e.payload.claim ?? ""),
        confidence: Number(e.payload.confidence ?? 0),
      });
    }
  }
  const hypotheses = Array.from(hypothesesMap.values());

  const isRunning = run?.status === "running";

  // ── Shared tabs ──────────────────────────────────────────────────────────

  const tabs = [
    { href: `/runs/${runId}`,          label: "Overview"  },
    { href: `/runs/${runId}/contract`, label: "Contract"  },
    { href: `/runs/${runId}/society`,  label: "Society"   },
    { href: `/runs/${runId}/evidence`, label: "Evidence"  },
    { href: `/runs/${runId}/verdict`,  label: "Verdict"   },
  ];

  // ── Render ───────────────────────────────────────────────────────────────

  if (error) {
    return (
      <div className="mx-auto max-w-wide px-5 sm:px-8 py-10">
        {isRunNotFoundError(error) ? (
          <RunNotFoundState runId={runId} />
        ) : (
          <ErrorState message={error} />
        )}
      </div>
    );
  }

  if (!run) {
    return (
      <div className="mx-auto max-w-wide px-5 sm:px-8 py-10">
        <LoadingState label="Loading run…" rows={4} />
      </div>
    );
  }

  const statusBadge =
    run.status === "running" ? (
      <StatusBadge variant="running" />
    ) : run.status === "failed" ? (
      <StatusBadge variant="failed" />
    ) : (
      <StatusBadge variant="completed" />
    );

  // Board verdict shape (null-safe — verdict may still be fetching)
  const boardVerdict = verdict
    ? {
        root_cause: verdict.root_cause,
        rejected_hypotheses: verdict.rejected_hypotheses,
        confidence: verdict.confidence,
      }
    : null;

  return (
    <div className="mx-auto max-w-wide px-5 sm:px-8 py-10">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <PageHeader
        back={{ href: `/incidents/${run.incident_id}`, label: "Incident" }}
        eyebrow={`${runId} · ${run.mode}`}
        title={incident?.title ?? "Loading incident…"}
        action={statusBadge}
      />

      {/* ── Tabs ───────────────────────────────────────────────────────── */}
      <Tabs tabs={tabs} className="mb-12" />

      {/* ── Body: running ──────────────────────────────────────────────── */}
      {isRunning && (
        <div className="space-y-12">
          <div aria-live="polite">
            <LoadingState label="Agents investigating…" rows={2} />
          </div>

          {events.length > 0 && (
            <Section label="Events so far">
              <Timeline events={events} />
            </Section>
          )}

          {(run.metrics?.tool_calls_total !== undefined ||
            run.metrics?.agent_turns_used !== undefined) && (
            <Section label="Progress">
              <MetricRow
                metrics={[
                  { value: run.metrics?.tool_calls_total ?? 0, label: "Tool calls" },
                  { value: run.metrics?.agent_turns_used ?? 0, label: "Agent turns" },
                ]}
              />
            </Section>
          )}
        </div>
      )}

      {/* ── Body: completed — society ───────────────────────────────────── */}
      {run.status === "completed" && run.mode === "society" && (
        <div className="space-y-16">

          {/* 1. Verdict summary — the answer up top */}
          {verdict && (
            <Section label="Verdict">
              <VerdictSummary verdict={verdict} compact />
            </Section>
          )}

          {/* 2. Human approval gate */}
          <Section label="Human approval">
            <ApprovalGate
              runId={runId}
              requiresApproval={verdict?.requires_human_approval ?? run.metrics?.requires_human_approval ?? false}
              approval={run.approval ?? null}
              onDecision={refetchRun}
            />
            <div className="mt-4">
              <RolloutPanel
                runId={runId}
                requiresApproval={verdict?.requires_human_approval ?? run.metrics?.requires_human_approval ?? false}
                approved={run.approval?.decision === "approved"}
                rollout={run.rollout ?? []}
                onChange={refetchRun}
              />
            </div>
          </Section>

          {/* 3. Agent society — Broker Constellation (compact) */}
          <Section label="Agent society">
            <IncidentTrace
              variant="run"
              events={events}
              hypotheses={hypotheses}
              disagreement={
                disagreement
                  ? {
                      detected: disagreement.detected,
                      reason: disagreement.reason,
                      max_confidence_gap: disagreement.max_confidence_gap,
                    }
                  : null
              }
              verdict={boardVerdict}
            />
          </Section>

          {/* 4. Key metrics */}
          <Section label="Run metrics">
            <MetricRow
              metrics={[
                { value: run.metrics?.tool_calls_total ?? 0, label: "Tool calls" },
                { value: run.metrics?.agent_turns_used ?? 0, label: "Agent turns" },
                { value: run.metrics?.tokens_estimated ?? 0, label: "Tokens est." },
                {
                  value: run.metrics?.disagreement_detected ? "yes" : "no",
                  label: "Disagreement detected",
                  tone: run.metrics?.disagreement_detected ? "warn" : undefined,
                },
                {
                  value:
                    run.metrics?.disagreement_resolved === undefined
                      ? "unknown"
                      : run.metrics.disagreement_resolved
                        ? "yes"
                        : "no",
                  label: "Resolved by judge",
                  tone: run.metrics?.disagreement_resolved ? "ok" : undefined,
                },
              ]}
            />
          </Section>
        </div>
      )}

      {/* ── Body: completed — baseline ──────────────────────────────────── */}
      {run.status === "completed" && run.mode === "baseline" && (
        <div className="space-y-16">

          {/* 1. Verdict summary */}
          {verdict && (
            <Section label="Verdict">
              <VerdictSummary verdict={verdict} compact />
            </Section>
          )}

          {/* 2. Human approval gate */}
          <Section label="Human approval">
            <ApprovalGate
              runId={runId}
              requiresApproval={verdict?.requires_human_approval ?? run.metrics?.requires_human_approval ?? false}
              approval={run.approval ?? null}
              onDecision={refetchRun}
            />
            <div className="mt-4">
              <RolloutPanel
                runId={runId}
                requiresApproval={verdict?.requires_human_approval ?? run.metrics?.requires_human_approval ?? false}
                approved={run.approval?.decision === "approved"}
                rollout={run.rollout ?? []}
                onChange={refetchRun}
              />
            </div>
          </Section>

          {/* 3. Single-agent note — no society diagram */}
          <Section label="Single-agent run">
            <p className="text-[14px] text-ink-3 leading-relaxed">
              This run used a single agent under the same governance envelope — it built an ARCL
              contract, routed every tool call through the Tool Broker, and spent against the same
              budget ledger. What it lacks is the multi-agent society: no competing hypotheses,
              dialogue, negotiation, or judge-resolved disagreement.
            </p>
          </Section>

          {/* 4. Key metrics */}
          <Section label="Run metrics">
            <MetricRow
              metrics={[
                { value: run.metrics?.tool_calls_total ?? 0, label: "Tool calls" },
                { value: run.metrics?.agent_turns_used ?? 0, label: "Agent turns" },
                { value: run.metrics?.tokens_estimated ?? 0, label: "Tokens est." },
              ]}
            />
          </Section>
        </div>
      )}

      {/* ── Body: failed ───────────────────────────────────────────────── */}
      {run.status === "failed" && (
        <ErrorState
          message={
            run.final_verdict ??
            "This run failed. Check the event timeline in the Society tab for details."
          }
        />
      )}
    </div>
  );
}
