"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getRunEvents, getRun, getRunVerdict } from "@/lib/api";
import {
  PageHeader,
  Tabs,
  Timeline,
  Section,
  LoadingState,
  ErrorState,
  EmptyState,
} from "@/components";
import { HypothesisBoard } from "@/components/HypothesisBoard";
import { IncidentTrace } from "@/components/IncidentTrace";
import { isRunNotFoundError, RunNotFoundState } from "@/components/RunNotFoundState";
import type { Run, RunEvent, DisagreementPayload, Verdict } from "@/types";

function asDisagreementPayload(p: Record<string, unknown>): DisagreementPayload | null {
  if (typeof p.detected === "boolean") return p as unknown as DisagreementPayload;
  return null;
}

export default function RunSocietyPage() {
  const params = useParams<{ run_id: string }>();
  const runId = params.run_id;

  const [run, setRun] = useState<Run | null>(null);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    Promise.all([getRun(runId), getRunEvents(runId)])
      .then(([r, evs]) => {
        if (cancelled) return;
        setRun(r);
        setEvents(evs);

        // Fetch verdict once we know the run is complete
        if (r.status === "completed" || r.status === "failed") {
          getRunVerdict(runId)
            .then((vd) => { if (!cancelled) setVerdict(vd); })
            .catch(() => null);
        }

        setLoading(false);
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setError(e.message);
          setLoading(false);
        }
      });

    return () => { cancelled = true; };
  }, [runId]);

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

  // Derive first detected disagreement
  const disagreement = events
    .filter((e) => e.event_type === "disagreement")
    .map((e) => asDisagreementPayload(e.payload))
    .find((dp): dp is DisagreementPayload => dp !== null && dp.detected) ?? null;

  const boardVerdict = verdict
    ? {
        root_cause: verdict.root_cause,
        rejected_hypotheses: verdict.rejected_hypotheses,
        confidence: verdict.confidence,
      }
    : null;

  const tabs = [
    { href: `/runs/${runId}`,          label: "Overview" },
    { href: `/runs/${runId}/contract`, label: "Contract" },
    { href: `/runs/${runId}/society`,  label: "Society"  },
    { href: `/runs/${runId}/evidence`, label: "Evidence" },
    { href: `/runs/${runId}/verdict`,  label: "Verdict"  },
  ];

  return (
    <div className="mx-auto max-w-wide px-5 sm:px-8 py-10">

      <PageHeader
        back={{ href: `/runs/${runId}`, label: "Run" }}
        eyebrow={runId}
        title="Society"
      />

      <Tabs tabs={tabs} className="mb-12" />

      {loading && <LoadingState label="Loading society events…" rows={5} />}
      {error && (
        isRunNotFoundError(error) ? (
          <RunNotFoundState runId={runId} />
        ) : (
          <ErrorState message={error} />
        )
      )}

      {!loading && !error && events.length === 0 && (
        <EmptyState
          title="No society data"
          message="No agent events were recorded for this run."
        />
      )}

      {!loading && !error && events.length > 0 && run?.mode === "society" && (
        <div className="space-y-16">

          {/* Live incident trace — primary animated visualization */}
          <Section label="Live trace">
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

          {/* ACH board — data breakdown below the graph */}
          <Section label="Agent society">
            <HypothesisBoard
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

          {/* Run log — full step-by-step timeline, prominently labelled */}
          <Section label="Run log">
            <Timeline events={events} />
          </Section>

        </div>
      )}

      {!loading && !error && events.length > 0 && run?.mode === "baseline" && (
        <div className="space-y-16">

          <p className="text-[14px] text-ink-3 leading-relaxed">
            Single-agent run — no agent society.
          </p>

          {/* Run log still shown for baseline so the event timeline is accessible */}
          <Section label="Run log">
            <Timeline events={events} />
          </Section>

        </div>
      )}
    </div>
  );
}
