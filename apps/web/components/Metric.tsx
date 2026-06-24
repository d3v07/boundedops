"use client";

import type { ReactNode } from "react";
import { CountUp } from "@/components/Motion";

const TONE_CLS: Record<string, string> = {
  ok:      "text-ok",
  warn:    "text-warn",
  bad:     "text-bad",
  accent:  "text-accent",
  default: "text-ink",
};

export interface MetricProps {
  value: ReactNode;
  label: string;
  hint?: string;
  tone?: "ok" | "warn" | "bad" | "accent";
}

// Matches: optional prefix chars, then an integer or decimal (with optional
// thousands commas), then an optional suffix. Groups:
//   1 → prefix (non-digit, non-dot, non-comma chars before the number)
//   2 → raw numeric string (digits, dots, commas — may include "12/12" first part)
//   3 → suffix (everything after the number)
//
// Special case for fractions like "12/12": we only count the leading number and
// treat "/12" as the suffix, since the regex stops at the first non-numeric char
// after the number.
const NUMERIC_RE = /^([^0-9]*)([0-9][0-9,]*(?:\.[0-9]*)?)(.*)$/;

interface Parsed {
  numeric: number;
  decimals: number;
  prefix: string;
  suffix: string;
}

function parseValue(value: ReactNode): Parsed | null {
  try {
    if (typeof value === "number" && isFinite(value)) {
      const decimals = value % 1 !== 0
        ? String(value).split(".")[1]?.length ?? 0
        : 0;
      return { numeric: value, decimals, prefix: "", suffix: "" };
    }

    if (typeof value !== "string") return null;

    const trimmed = value.trim();
    if (!trimmed) return null;

    const m = NUMERIC_RE.exec(trimmed);
    if (!m) return null;

    const prefix = m[1];
    const rawNum = m[2].replace(/,/g, ""); // strip thousands separators
    const suffix = m[3];

    const numeric = parseFloat(rawNum);
    if (!isFinite(numeric)) return null;

    // Count decimals from the raw string (after removing commas)
    const dotIdx = rawNum.indexOf(".");
    const decimals = dotIdx === -1 ? 0 : rawNum.length - dotIdx - 1;

    return { numeric, decimals, prefix, suffix };
  } catch {
    return null;
  }
}

export function Metric({ value, label, hint, tone }: MetricProps) {
  const valueCls = tone ? (TONE_CLS[tone] ?? TONE_CLS.default) : TONE_CLS.default;
  const parsed = parseValue(value);

  const renderedValue = parsed ? (
    <CountUp
      value={parsed.numeric}
      decimals={parsed.decimals}
      prefix={parsed.prefix}
      suffix={parsed.suffix}
      className={valueCls}
    />
  ) : (
    <span className={`tnum ${valueCls}`}>{value}</span>
  );

  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <p className="label">{label}</p>
      <p className={`tnum text-2xl leading-none ${valueCls}`}>
        {renderedValue}
      </p>
      {hint && (
        <p className="font-mono text-[11px] text-ink-3 mt-0.5">{hint}</p>
      )}
    </div>
  );
}

export interface MetricRowProps {
  metrics: MetricProps[];
  className?: string;
}

export function MetricRow({ metrics, className = "" }: MetricRowProps) {
  return (
    <div
      className={`flex flex-wrap gap-x-10 gap-y-4 ${className}`}
      role="list"
      aria-label="Metrics"
    >
      {metrics.map((m) => (
        <div key={m.label} role="listitem">
          <Metric {...m} />
        </div>
      ))}
    </div>
  );
}
