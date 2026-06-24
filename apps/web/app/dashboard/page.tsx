"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { getIncidents, getLatestEval, listRuns } from "@/lib/api";
import type { IncidentSummary, LatestEval, EvalStats, RunListItem } from "@/types";
import {
  PageHeader,
  Card,
  Section,
  StatusBadge,
  EmptyState,
  LoadingState,
  ErrorState,
} from "@/components";
import { CountUp, Stagger, StaggerItem } from "@/components/Motion";

/* ── Benchmark card ───────────────────────────────────────────────────────── */

function BenchmarkCard({ ev }: { ev: LatestEval | null }) {
  const action = (
    <Link
      href="/evals"
      className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-3 hover:text-accent transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded-sm"
    >
      Full report
      <ArrowRight aria-hidden="true" size={11} />
    </Link>
  );

  if (!ev || !ev.baseline || !ev.society) {
    return (
      <EmptyState
        title="No evaluation yet"
        message="Run an evaluation from the Eval Harness to see baseline vs. society results."
        action={
          <Link
            href="/evals"
            className="inline-flex items-center gap-1.5 rounded border border-accent/40 bg-accent-soft px-3 py-1.5 font-mono text-[11px] text-accent transition-colors hover:border-accent/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
          >
            Go to Eval Harness
            <ArrowRight aria-hidden="true" size={11} />
          </Link>
        }
      />
    );
  }

  const { baseline, society } = ev as { baseline: EvalStats; society: EvalStats };
  const total = ev.total_incidents ?? society.count;

  return (
    <Card eyebrow="Benchmark · Baseline vs Society" action={action}>
      {/* Big comparison numbers */}
      <div className="flex flex-wrap items-end gap-6 mb-4" role="list" aria-label="Score comparison">
        <div role="listitem" className="flex flex-col gap-0.5">
          <p className="label">Society</p>
          <p className="h-display text-ink" aria-label={`Society score ${society.avg_score.toFixed(2)}`}>
            <CountUp value={society.avg_score} decimals={2} />
          </p>
        </div>
        <div role="listitem" className="flex flex-col gap-0.5 pb-0.5">
          <p className="label">Baseline</p>
          <p className="text-3xl font-semibold text-ink-2" aria-label={`Baseline score ${baseline.avg_score.toFixed(2)}`}>
            <CountUp value={baseline.avg_score} decimals={2} />
          </p>
        </div>
        <div role="listitem" className="flex flex-col gap-0.5 pb-0.5">
          <p className="label">Incidents</p>
          <p className="text-3xl font-semibold text-ink-2" aria-label={`${total} incidents evaluated`}>
            <CountUp value={total} decimals={0} />
          </p>
        </div>
      </div>
      <p className="font-mono text-[12px] text-ink-3">
        Root cause correct: society{" "}
        <CountUp value={society.root_cause_correct} decimals={0} />/{total} · baseline{" "}
        <CountUp value={baseline.root_cause_correct} decimals={0} />/{total} · conflicts resolved{" "}
        <CountUp value={society.disagreements_resolved} decimals={0} />
      </p>
    </Card>
  );
}

/* ── Incident rows ────────────────────────────────────────────────────────── */

interface QueueRowProps {
  inc: IncidentSummary;
}

function QueueRow({ inc }: QueueRowProps) {
  return (
    <StaggerItem>
      <Link
        href={`/incidents/${inc.id}`}
        className="group flex items-center gap-4 px-5 py-3.5 hover:bg-subtle transition-colors border-b border-line last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <StatusBadge variant="severity" severity={inc.severity} />
        <span className="flex-1 min-w-0">
          <span className="block text-[14px] font-medium text-ink group-hover:text-ink transition-colors sm:truncate">
            {inc.title}
          </span>
          <span className="block sm:hidden mt-0.5 font-mono text-[11px] text-ink-3">
            {inc.service}
          </span>
        </span>
        <span className="hidden sm:block shrink-0 font-mono text-[11px] text-ink-3">
          {inc.service}
        </span>
        <ArrowRight
          aria-hidden="true"
          size={13}
          className="shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
        />
      </Link>
    </StaggerItem>
  );
}

interface ResolvedRowProps {
  inc: IncidentSummary;
  runId: string;
}

function ResolvedRow({ inc, runId }: ResolvedRowProps) {
  return (
    <StaggerItem>
      <Link
        href={`/runs/${runId}`}
        className="group flex items-center gap-4 px-5 py-3.5 hover:bg-subtle transition-colors border-b border-line last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <StatusBadge variant="severity" severity={inc.severity} />
        <span className="flex-1 min-w-0">
          <span className="block text-[14px] font-medium text-ink-2 group-hover:text-ink transition-colors sm:truncate">
            {inc.title}
          </span>
          <span className="block sm:hidden mt-0.5 font-mono text-[11px] text-ink-3">
            {inc.service}
          </span>
        </span>
        <span className="hidden sm:block shrink-0 font-mono text-[11px] text-ink-3">
          {inc.service}
        </span>
        {/* Text label required for a11y — color alone is not enough */}
        <span className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-ok-soft text-ok" aria-label="resolved">
          resolved
        </span>
        <ArrowRight
          aria-hidden="true"
          size={13}
          className="shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
        />
      </Link>
    </StaggerItem>
  );
}

/* ── Helpers ──────────────────────────────────────────────────────────────── */

/** Returns a map of incident_id → latest completed run id. O(n) single pass. */
function buildCompletedRunMap(runs: RunListItem[]): Map<string, string> {
  const completed = runs.filter((r) => r.status === "completed");
  // Sort descending by completed_at (ISO strings sort lexicographically)
  const sorted = [...completed].sort((a, b) =>
    (b.completed_at ?? "").localeCompare(a.completed_at ?? ""),
  );
  const map = new Map<string, string>();
  for (const r of sorted) {
    if (!map.has(r.incident_id)) {
      map.set(r.incident_id, r.id);
    }
  }
  return map;
}

/* ── Page ─────────────────────────────────────────────────────────────────── */

export default function DashboardPage() {
  const [incidents, setIncidents] = useState<IncidentSummary[] | null>(null);
  const [evalData, setEvalData] = useState<LatestEval | null>(null);
  const [runs, setRuns] = useState<RunListItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getIncidents(),
      getLatestEval().catch(() => ({} as LatestEval)),
      listRuns().catch(() => [] as RunListItem[]),
    ])
      .then(([inc, ev, runList]) => {
        if (cancelled) return;
        setIncidents(inc);
        setEvalData(ev);
        setRuns(runList);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => { cancelled = true; };
  }, []);

  const loading = incidents === null && !error;

  // Derive queue vs resolved once data is ready
  const completedRunMap = incidents && runs.length >= 0
    ? buildCompletedRunMap(runs)
    : null;

  const queue = incidents
    ? incidents.filter((inc) => !completedRunMap?.has(inc.id))
    : [];
  const resolved = incidents
    ? incidents.filter((inc) => completedRunMap?.has(inc.id))
    : [];

  return (
    <div className="mx-auto max-w-wide px-5 sm:px-8 py-12">

      <PageHeader title="Incidents" />

      {/* Benchmark */}
      <Section className="mb-16">
        {loading ? (
          <LoadingState label="Loading benchmark…" rows={2} />
        ) : (
          <BenchmarkCard ev={evalData} />
        )}
      </Section>

      {/* Error */}
      {error && <ErrorState message={error} />}

      {/* Loading */}
      {loading && <LoadingState rows={4} label="Loading incidents…" />}

      {/* All incidents resolved or empty */}
      {!loading && !error && incidents && incidents.length === 0 && (
        <EmptyState
          title="No incidents found"
          message="Check the API connection. The backend must be running for incidents to load."
        />
      )}

      {!loading && !error && incidents && incidents.length > 0 && (
        <div className="space-y-10">
          {/* Queue */}
          {queue.length > 0 && (
            <Section label={`Queue · ${queue.length}`}>
              <div className="rounded border border-line overflow-hidden bg-bg">
                <Stagger gap={0.055}>
                  <ul aria-label="Incident queue">
                    {queue.map((inc) => (
                      <QueueRow key={inc.id} inc={inc} />
                    ))}
                  </ul>
                </Stagger>
              </div>
            </Section>
          )}

          {/* Resolved */}
          {resolved.length > 0 && (
            <Section label={`Resolved · ${resolved.length}`}>
              <div className="rounded border border-line overflow-hidden bg-bg">
                <Stagger gap={0.055}>
                  <ul aria-label="Resolved incidents">
                    {resolved.map((inc) => (
                      <ResolvedRow
                        key={inc.id}
                        inc={inc}
                        runId={completedRunMap!.get(inc.id)!}
                      />
                    ))}
                  </ul>
                </Stagger>
              </div>
            </Section>
          )}
        </div>
      )}

    </div>
  );
}
