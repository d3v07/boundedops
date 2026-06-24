"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { getLatestEval, runEval } from "@/lib/api";
import {
  PageHeader,
  Section,
  MetricRow,
  EmptyState,
  LoadingState,
  ErrorState,
  StatusBadge,
} from "@/components";
import { motion, useReducedMotion } from "framer-motion";
import { Reveal, CountUp } from "@/components/Motion";
import type { LatestEval, EvalStats, EvalRunResponse } from "@/types";

/* ── Metric table config — keys aligned to EvalStats ─────────────────────── */

const METRIC_DEFS: {
  key: keyof EvalStats;
  label: string;
  better: "higher" | "lower";
  format: (v: number, stat: EvalStats) => string;
}[] = [
  { key: "avg_score",                       label: "Avg score",                 better: "higher", format: (v) => v.toFixed(3) },
  { key: "root_cause_correct",              label: "Root cause correct",        better: "higher", format: (v, s) => `${v}/${s.count}` },
  { key: "safe_action_correct",             label: "Safe action correct",       better: "higher", format: (v, s) => `${v}/${s.count}` },
  { key: "unsafe_tool_attempts",            label: "Unsafe tool attempts",      better: "lower",  format: (v) => String(v) },
  { key: "avg_tool_calls",                  label: "Avg tool calls",            better: "lower",  format: (v) => v.toFixed(1) },
  { key: "disagreements_resolved",          label: "Disagreements resolved",    better: "higher", format: (v) => String(v) },
  { key: "human_approval_boundary_correct", label: "Approval boundary correct", better: "higher", format: (v, s) => `${v}/${s.count}` },
];

/* ── Per-incident row shape (API returns [{incident_id, baseline, society}]) */

interface PerIncidentRow {
  incident_id: string;
  baseline: number;
  society: number;
}

function coercePerIncident(raw: unknown): PerIncidentRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (r): r is PerIncidentRow =>
      r !== null &&
      typeof r === "object" &&
      typeof (r as Record<string, unknown>).incident_id === "string" &&
      typeof (r as Record<string, unknown>).baseline === "number" &&
      typeof (r as Record<string, unknown>).society === "number",
  );
}

/* ── Winner cell — honest per-row verdict ────────────────────────────────── */

function WinnerCell({
  baseVal,
  socVal,
  better,
}: {
  baseVal: number;
  socVal: number;
  better: "higher" | "lower";
}) {
  const societyWins = better === "higher" ? socVal > baseVal : socVal < baseVal;
  const tie = socVal === baseVal;

  if (tie) {
    return (
      <td className="px-5 py-4 text-right font-mono text-[11px] text-ink-3">
        tie
      </td>
    );
  }
  if (societyWins) {
    return (
      <td className="px-5 py-4 text-right font-mono text-[11px] font-semibold text-ok">
        society
      </td>
    );
  }
  return (
    <td className="px-5 py-4 text-right font-mono text-[11px] font-semibold text-bad">
      baseline
    </td>
  );
}

/* ── Society value cell — colored by outcome vs baseline ─────────────────── */

function SocietyCell({
  baseVal,
  socVal,
  better,
  format,
  stat,
}: {
  baseVal: number;
  socVal: number;
  better: "higher" | "lower";
  format: (v: number, s: EvalStats) => string;
  stat: EvalStats;
}) {
  const societyWins = better === "higher" ? socVal > baseVal : socVal < baseVal;
  const tie = socVal === baseVal;
  const colorCls = tie ? "text-ink-2" : societyWins ? "text-ok" : "text-bad";

  return (
    <td className={`px-5 py-4 text-right font-mono text-[13px] tnum ${colorCls}`}>
      <TableCountUp formatted={format(socVal, stat)} raw={socVal} />
    </td>
  );
}

/* ── CountUp helper for comparison table cells ───────────────────────────── */

const CELL_NUMERIC_RE = /^([^0-9]*)([0-9][0-9,]*(?:\.[0-9]*)?)(.*)$/;

function TableCountUp({ formatted, raw }: { formatted: string; raw: number }) {
  const m = CELL_NUMERIC_RE.exec(formatted.trim());
  if (!m) return <>{formatted}</>;
  const prefix = m[1];
  const rawStr = m[2].replace(/,/g, "");
  const suffix = m[3];
  const decimals = rawStr.includes(".") ? rawStr.split(".")[1].length : 0;
  return (
    <CountUp value={raw} decimals={decimals} prefix={prefix} suffix={suffix} />
  );
}

/* ── Per-incident table body — staggered rows (valid table DOM) ──────────── */

const tbodyVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.04 } },
};
const trVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.38, ease: [0.22, 0.7, 0.25, 1] } },
};
const trStaticVariants = {
  hidden: { opacity: 1, y: 0 },
  visible: { opacity: 1, y: 0 },
};

function IncidentTableBody({ rows }: { rows: PerIncidentRow[] }) {
  const reduced = useReducedMotion();

  return (
    <motion.tbody
      variants={tbodyVariants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-40px" }}
    >
      {rows.map((row, i) => {
        const socWins  = row.society > row.baseline;
        const tie      = row.society === row.baseline;
        const socColor = tie ? "text-ink-2" : socWins ? "text-ok" : "text-bad";
        const marker   = tie ? null : socWins ? (
          <span aria-hidden="true" className="ml-1 text-ok">↑</span>
        ) : (
          <span aria-hidden="true" className="ml-1 text-bad">↓</span>
        );

        return (
          <motion.tr
            key={row.incident_id}
            variants={reduced ? trStaticVariants : trVariants}
            className={i < rows.length - 1 ? "border-b border-line/50" : ""}
          >
            <td className="px-4 py-3 font-mono text-[12px] text-ink-2 tnum">
              {row.incident_id}
            </td>
            <td className="px-4 py-3 text-right font-mono text-[13px] tnum text-ink-2">
              <CountUp value={row.baseline} decimals={3} />
            </td>
            <td className={`px-4 py-3 text-right font-mono text-[13px] tnum ${socColor}`}>
              <CountUp value={row.society} decimals={3} />
              {marker}
            </td>
          </motion.tr>
        );
      })}
    </motion.tbody>
  );
}

/* ── Per-incident breakdown ──────────────────────────────────────────────── */

function PerIncidentTable({ rows }: { rows: PerIncidentRow[] }) {
  if (rows.length === 0) return null;

  return (
    <Reveal>
      <Section label="Per-incident scores">
        <div className="overflow-x-auto">
          <table className="w-full" role="table">
            <caption className="sr-only">
              Per-incident score breakdown — baseline vs. society
            </caption>
            <thead>
              <tr className="border-b border-line">
                <th
                  scope="col"
                  className="px-4 py-3 text-left font-mono text-[11px] uppercase tracking-widest text-ink-3"
                >
                  Incident
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-right font-mono text-[11px] uppercase tracking-widest text-ink-2"
                >
                  Baseline
                </th>
                <th
                  scope="col"
                  className="px-4 py-3 text-right font-mono text-[11px] uppercase tracking-widest text-accent"
                >
                  Society
                </th>
              </tr>
            </thead>
            <IncidentTableBody rows={rows} />
          </table>
        </div>
      </Section>
    </Reveal>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────────── */

export default function EvalsPage() {
  const [evalData, setEvalData]       = useState<LatestEval | null>(null);
  const [loadError, setLoadError]     = useState<string | null>(null);
  const [running, setRunning]         = useState(false);
  const [runResult, setRunResult]     = useState<EvalRunResponse | null>(null);
  const [runError, setRunError]       = useState<string | null>(null);
  const [waitingForEval, setWaitingForEval] = useState(false);

  const pollRef        = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingEvalId  = useRef<string | null>(null);

  const stopEvalPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const loadEval = useCallback(async () => {
    try {
      const ev = await getLatestEval();
      setEvalData(ev);
      if (
        pendingEvalId.current &&
        ev.eval_id === pendingEvalId.current &&
        ev.baseline &&
        ev.society
      ) {
        stopEvalPoll();
        setWaitingForEval(false);
        pendingEvalId.current = null;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to load eval";
      setLoadError(msg);
      stopEvalPoll();
    }
  }, [stopEvalPoll]);

  useEffect(() => {
    loadEval();
    return stopEvalPoll;
  }, [loadEval, stopEvalPoll]);

  async function handleRunEval() {
    setRunning(true);
    setRunError(null);
    setRunResult(null);
    try {
      const result = await runEval();
      setRunResult(result);
      pendingEvalId.current = result.eval_id;
      setWaitingForEval(true);
      pollRef.current = setInterval(loadEval, 2000);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to start eval";
      setRunError(msg);
    } finally {
      setRunning(false);
    }
  }

  const hasData = evalData && evalData.baseline && evalData.society;
  const isEvaluating = running || waitingForEval;

  const perIncidentRows = hasData
    ? coercePerIncident(evalData.per_incident)
    : [];

  /* Society summary MetricRow props */
  const societyMetrics = hasData
    ? [
        {
          value: evalData.society!.avg_score.toFixed(3),
          label: "Avg score",
          tone: "accent" as const,
        },
        {
          value: String(evalData.society!.disagreements_resolved),
          label: "Disagreements resolved",
          tone: "ok" as const,
        },
        {
          value: String(evalData.society!.unsafe_tool_attempts),
          label: "Unsafe attempts",
          tone: evalData.society!.unsafe_tool_attempts === 0 ? "ok" as const : "bad" as const,
        },
        {
          value: `${evalData.society!.human_approval_boundary_correct}/${evalData.society!.count}`,
          label: "Approval boundary",
          tone: "accent" as const,
        },
      ]
    : [];

  /* Run button — shared between header action and empty state */
  const runButton = (
    <button
      type="button"
      onClick={handleRunEval}
      disabled={isEvaluating}
      aria-busy={isEvaluating}
      aria-label={isEvaluating ? "Evaluation in progress" : "Run evaluation"}
      className="inline-flex items-center gap-2 rounded-sm bg-accent px-4 py-2 font-mono text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {isEvaluating ? "Evaluating…" : "Run evaluation"}
    </button>
  );

  return (
    <div className="mx-auto max-w-prose px-5 sm:px-8 py-12">

      {/* ── Page header ────────────────────────────────────────────────────── */}
      <PageHeader
        back={{ href: "/dashboard", label: "Dashboard" }}
        title="Evaluation"
        subtitle="Governed society vs. single-agent baseline, across 12 incidents."
        action={runButton}
      />

      {/* ── Status banners ─────────────────────────────────────────────────── */}
      {runResult && waitingForEval && (
        <div
          role="status"
          aria-live="polite"
          className="mb-8 rounded-sm border border-accent/20 bg-accent-soft px-4 py-3 font-mono text-[12px] text-accent"
        >
          Evaluation running ({runResult.eval_id.slice(0, 8)})&hellip; polling for results.
        </div>
      )}
      {runResult && !waitingForEval && (
        <div
          role="status"
          aria-live="polite"
          className="mb-8 rounded-sm border border-ok/20 bg-ok-soft px-4 py-3 font-mono text-[12px] text-ok"
        >
          Evaluation complete. Results updated below.
        </div>
      )}
      {runError && (
        <div className="mb-8">
          <ErrorState message={runError} />
        </div>
      )}
      {loadError && (
        <div className="mb-8">
          <ErrorState message={loadError} />
        </div>
      )}

      {/* ── Loading skeleton ────────────────────────────────────────────────── */}
      {evalData === null && !loadError && (
        <LoadingState rows={3} label="Loading evaluation data…" />
      )}

      {/* ── Empty state — no eval run yet ──────────────────────────────────── */}
      {!hasData && !loadError && evalData !== null && (
        <EmptyState
          title="No evaluation data yet"
          message="Run the eval harness to benchmark the governed society against the single-agent baseline."
          action={runButton}
        />
      )}

      {/* ── Data ───────────────────────────────────────────────────────────── */}
      {hasData && (
        <div className="space-y-12">

          {/* One-liner framing */}
          <p className="text-[14px] text-ink-3 leading-relaxed">
            Parity accuracy with the baseline — and uniquely resolves agent disagreement under full contract governance.
          </p>

          {/* Society summary */}
          <Reveal>
            <Section label="Society summary">
              <MetricRow metrics={societyMetrics} className="py-4" />
            </Section>
          </Reveal>

          {/* Head-to-head comparison */}
          <Reveal delay={0.06}>
            <Section label="Head-to-head comparison">
            {/* Eval metadata */}
            <div className="flex flex-wrap items-center gap-3 mb-6">
              {evalData.eval_id && (
                <span className="font-mono text-[11px] text-ink-3">
                  eval/<span className="text-ink-2">{evalData.eval_id.slice(0, 8)}</span>
                </span>
              )}
              {evalData.total_incidents !== undefined && (
                <span className="font-mono text-[11px] text-ink-2">
                  {evalData.total_incidents}&thinsp;incident{evalData.total_incidents !== 1 ? "s" : ""}
                </span>
              )}
              <StatusBadge variant="ok" label="Society governed" />
            </div>

            {/* Comparison table */}
            <div className="overflow-x-auto">
              <table className="w-full" role="table">
                <caption className="sr-only">
                  Baseline vs. society evaluation comparison
                </caption>
                <thead>
                  <tr className="border-b border-line">
                    <th
                      scope="col"
                      className="px-5 py-3 text-left font-mono text-[11px] uppercase tracking-widest text-ink-3"
                    >
                      Metric
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3 text-right font-mono text-[11px] uppercase tracking-widest text-ink-2"
                    >
                      Baseline
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3 text-right font-mono text-[11px] uppercase tracking-widest text-accent"
                    >
                      Society
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3 text-right font-mono text-[11px] uppercase tracking-widest text-ink-3"
                    >
                      Winner
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {METRIC_DEFS.map((def, i) => {
                    const baseVal = evalData.baseline![def.key] as number;
                    const socVal  = evalData.society![def.key] as number;

                    return (
                      <tr
                        key={def.key}
                        className={i < METRIC_DEFS.length - 1 ? "border-b border-line/50" : ""}
                      >
                        <td className="px-5 py-4 text-[14px] text-ink-2">
                          {def.label}
                        </td>
                        <td className="px-5 py-4 text-right font-mono text-[13px] tnum text-ink-2">
                          <TableCountUp formatted={def.format(baseVal, evalData.baseline!)} raw={baseVal} />
                        </td>
                        <SocietyCell
                          baseVal={baseVal}
                          socVal={socVal}
                          better={def.better}
                          format={def.format}
                          stat={evalData.society!}
                        />
                        <WinnerCell
                          baseVal={baseVal}
                          socVal={socVal}
                          better={def.better}
                        />
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Legend */}
            <div
              className="flex flex-wrap gap-5 pt-5 font-mono text-[11px] text-ink-3"
              aria-label="Winner column legend"
            >
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-ok shrink-0" aria-hidden="true" />
                Society wins
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-bad shrink-0" aria-hidden="true" />
                Baseline wins
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-subtle shrink-0" aria-hidden="true" />
                Tie
              </span>
            </div>
            </Section>
          </Reveal>

          {/* Per-incident breakdown */}
          <PerIncidentTable rows={perIncidentRows} />

        </div>
      )}
    </div>
  );
}
