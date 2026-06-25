"use client";

/**
 * Section 6 — Efficiency proof vs baseline
 * Signature animation: bars grow from zero (scaleY from 0, transformOrigin bottom, spring)
 * with CountUp per bar. Honest: tool-call advantage for baseline is shown truthfully.
 */

import { useRef } from "react";
import { motion, useReducedMotion, useInView } from "framer-motion";
import { Reveal, CountUp } from "@/components/Motion";

/* ── Bar chart data — canonical numbers from evals/results/comparison_summary.json
 * (n=12, reasoning tier qwen3-32b, negotiation on). Avg score 0.87 vs 0.75; disagreements
 * resolved 6 vs 0 (judge-adjudicated); both systems 0 unsafe attempts. Society spends MORE
 * tool calls (8.83 vs 3.42) — shown honestly as the trade-off the society loses on.
 * ─────────────────────────────────────────────────────────────────────────── */

interface BarDef {
  metric: string;
  society: number;
  baseline: number;
  format: (v: number) => string;
  higher_is_better: boolean;
  note?: string;
}

const BARS: BarDef[] = [
  {
    metric: "Avg score",
    society: 0.87,
    baseline: 0.75,
    format: (v) => v.toFixed(2),
    higher_is_better: true,
  },
  {
    metric: "Disagreements resolved",
    society: 6,
    baseline: 0,
    format: (v) => String(v),
    higher_is_better: true,
    note: "judge-adjudicated; baseline can't detect",
  },
  {
    metric: "Avg tool calls",
    society: 8.83,
    baseline: 3.42,
    format: (v) => v.toFixed(2),
    higher_is_better: false,
    note: "governance costs more — honest trade",
  },
];

/* Society wins on: avg score, disagreements resolved.
   Baseline wins on: tool-call volume (shown honestly as the third bar). */

function Bar({
  value,
  max,
  color,
  label,
  inView,
  decimals,
  reduced,
}: {
  value: number;
  max: number;
  color: string;
  label: string;
  inView: boolean;
  decimals: number;
  reduced: boolean;
}) {
  const pct = max === 0 ? 0 : Math.max(0, Math.min(1, value / max));

  return (
    <div className="flex flex-col items-center gap-2" style={{ minWidth: 0 }}>
      {/* Value */}
      <span
        className="tnum font-display font-semibold"
        style={{ fontSize: 18, color }}
        aria-label={`${label}: ${value}`}
      >
        {inView ? <CountUp value={value} decimals={decimals} /> : "0"}
      </span>

      {/* Bar track */}
      <div
        className="w-10 rounded-sm overflow-hidden"
        style={{ height: 80, background: "var(--bg-sunken)", position: "relative" }}
      >
        <motion.div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            background: color,
            transformOrigin: "bottom",
            borderRadius: "2px 2px 0 0",
          }}
          initial={{ scaleY: 0 }}
          animate={{ scaleY: inView ? pct : 0 }}
          transition={
            reduced
              ? { duration: 0 }
              : { type: "spring", stiffness: 80, damping: 18, mass: 0.8, delay: 0.1 }
          }
        />
      </div>

      {/* Label */}
      <span className="label text-center" style={{ fontSize: 9 }}>{label}</span>
    </div>
  );
}

function BarGroup({ bar, inView, reduced }: { bar: BarDef; inView: boolean; reduced: boolean }) {
  const max = Math.max(bar.society, bar.baseline, 1);
  const societyColor = bar.higher_is_better
    ? bar.society >= bar.baseline ? "var(--ok)" : "var(--bad)"
    : bar.society <= bar.baseline ? "var(--ok)" : "var(--bad)";
  const baselineColor = "var(--ink-3)";

  const decimals = bar.format(1).includes(".") ? 2 : 0;

  return (
    <div className="flex flex-col gap-5 px-5 py-6 bg-bg border-r border-line last:border-0">
      {/* Metric header */}
      <div>
        <p className="font-display font-medium text-ink" style={{ fontSize: 13 }}>{bar.metric}</p>
        {bar.note && (
          <p className="label mt-0.5" style={{ fontSize: 9 }}>{bar.note}</p>
        )}
      </div>

      {/* Bars */}
      <div className="flex gap-5 justify-center items-end" role="img" aria-label={`${bar.metric}: society ${bar.format(bar.society)}, baseline ${bar.format(bar.baseline)}`}>
        <Bar
          value={bar.society}
          max={max}
          color={societyColor}
          label="Society"
          inView={inView}
          decimals={decimals}
          reduced={reduced}
        />
        <Bar
          value={bar.baseline}
          max={max}
          color={baselineColor}
          label="Baseline"
          inView={inView}
          decimals={decimals}
          reduced={reduced}
        />
      </div>
    </div>
  );
}

export function EfficiencyProof() {
  const reduced = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section
      aria-labelledby="proof-heading"
      className="mx-auto max-w-wide px-5 sm:px-8"
      style={{ paddingTop: "clamp(64px, 9vw, 112px)", paddingBottom: "clamp(48px, 7vw, 96px)" }}
    >
      <Reveal>
        <p className="label mb-3" id="proof-heading">Society vs baseline</p>
        <p className="h-display mb-4" style={{ fontSize: "clamp(22px, 3.5vw, 36px)", maxWidth: "44ch" }}>
          Where governance makes the difference.
        </p>
        <p className="text-ink-2 mb-12" style={{ fontSize: 15, maxWidth: "52ch" }}>
          Both systems find the root cause (12/12) — but resolving the disagreement among the
          specialists is what lets the society commit to a sound, scoped safe fix 8/12 of the time,
          where the lone agent freezes and lands one only 3/12. Both reach zero unsafe actions; the
          society pays for that resolution in tool-call volume — shown honestly below.
        </p>
      </Reveal>

      <div ref={ref} className="rounded-[var(--radius)] border border-line overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 bg-line gap-px">
          {BARS.map((bar) => (
            <BarGroup key={bar.metric} bar={bar} inView={inView} reduced={reduced} />
          ))}
        </div>

        {/* Footer disclosure */}
        <div className="px-5 py-3 border-t border-line flex items-center gap-3">
          <span className="label">Society wins score + conflict resolution; baseline wins call volume</span>
          <span className="label ml-auto" style={{ color: "var(--ink-3)" }}>
            n=12 incidents · eval harness
          </span>
        </div>
      </div>
    </section>
  );
}
