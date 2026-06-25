"use client";

/**
 * Section 2 — Efficiency trust strip
 * Signature animation: CountUp on the headline stat, fires on scroll-in.
 * Honest numbers from the eval run — parity accuracy + governed conflict resolution.
 */

import { Reveal } from "@/components/Motion";
import { CountUp } from "@/components/Motion";

interface StatItem {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  label: string;
  note?: string;
}

const STATS: StatItem[] = [
  {
    value: 8,
    suffix: "/12",
    label: "Sound safe fix recommended",
    note: "vs 3/12 baseline",
  },
  {
    value: 0.87,
    decimals: 2,
    label: "Society avg score",
    note: "vs 0.75 baseline",
  },
  {
    value: 6,
    label: "Disagreements resolved",
    note: "by Judge · baseline 0",
  },
  {
    value: 0,
    label: "Unsafe actions slipped",
    note: "society: full brokerage",
  },
];

export function EfficiencyStrip() {
  return (
    <section
      aria-labelledby="efficiency-heading"
      className="mx-auto max-w-wide px-5 sm:px-8"
      style={{ paddingTop: "clamp(64px, 9vw, 112px)", paddingBottom: "clamp(48px, 7vw, 96px)" }}
    >
      <Reveal>
        <p className="label mb-3" id="efficiency-heading">
          Measured outcomes
        </p>
        <p
          className="h-display mb-12"
          style={{ fontSize: "clamp(22px, 3.5vw, 36px)", maxWidth: "44ch" }}
        >
          Both find the cause. The society delivers the fix. Zero unsafe actions.
        </p>
      </Reveal>

      <div
        className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-line rounded-[var(--radius)] overflow-hidden border border-line"
        role="list"
        aria-label="Measured system outcomes"
      >
        {STATS.map(({ value, decimals = 0, prefix = "", suffix = "", label, note }) => (
          <div
            key={label}
            role="listitem"
            className="bg-bg px-6 py-7 flex flex-col gap-1"
          >
            <span
              className="h-display tnum"
              style={{ fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 700 }}
              aria-label={`${prefix}${value.toFixed(decimals)}${suffix}`}
            >
              {prefix}
              <CountUp value={value} decimals={decimals} />
              {suffix}
            </span>
            <span className="label mt-0.5">{label}</span>
            {note && (
              <span
                className="font-mono text-ink-3 mt-1"
                style={{ fontSize: 11 }}
              >
                {note}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Context caveat */}
      <Reveal delay={0.1}>
        <p
          className="mt-6 text-ink-3 leading-relaxed"
          style={{ fontSize: 12, maxWidth: "64ch" }}
        >
          Diagnosis is the easy part — both systems find the root cause 12/12. The hard part is
          committing to a safe fix: the lone agent froze (recommended no action) on 4 of 12 incidents
          and punted on others, landing a sound action only 3/12. The governed society, by resolving
          disagreement among its specialists, recommended a concrete reversible fix 8/12 — at a
          disclosed higher tool-call cost (8.8 vs 3.4). The win is the resolution, not the diagnosis.
        </p>
      </Reveal>
    </section>
  );
}
