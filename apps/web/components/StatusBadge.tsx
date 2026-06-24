"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";

export type StatusBadgeVariant =
  | "running"
  | "completed"
  | "failed"
  | "severity"
  | "ok"
  | "warn"
  | "bad"
  | "neutral";

function normSeverity(raw: string): "critical" | "high" | "medium" | "low" {
  const s = (raw ?? "").toLowerCase().trim();
  if (s === "critical" || s === "sev1") return "critical";
  if (s === "high"     || s === "sev2") return "high";
  if (s === "medium"   || s === "sev3") return "medium";
  return "low";
}

const SEV_LABEL: Record<string, string> = {
  critical: "Critical",
  high:     "High",
  medium:   "Medium",
  low:      "Low",
};

const SEV_CLS: Record<string, string> = {
  critical: "bg-bad-soft text-bad",
  high:     "bg-bad-soft text-bad",
  medium:   "bg-warn-soft text-warn",
  low:      "bg-subtle text-ink-3",
};

const VARIANT_CLS: Record<string, string> = {
  running:   "bg-accent-soft text-accent",
  completed: "bg-ok-soft text-ok",
  failed:    "bg-bad-soft text-bad",
  ok:        "bg-ok-soft text-ok",
  warn:      "bg-warn-soft text-warn",
  bad:       "bg-bad-soft text-bad",
  neutral:   "bg-subtle text-ink-3",
};

const VARIANT_LABEL: Record<string, string> = {
  running:   "Running",
  completed: "Completed",
  failed:    "Failed",
  ok:        "OK",
  warn:      "Warn",
  bad:       "Error",
  neutral:   "Neutral",
};

export interface StatusBadgeProps {
  variant: StatusBadgeVariant;
  severity?: string;
  label?: string;
  children?: ReactNode;
}

function LiveDot() {
  const reduced = useReducedMotion();

  if (reduced) {
    return (
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full bg-[#f97316] shrink-0"
      />
    );
  }

  return (
    <motion.span
      aria-hidden="true"
      className="h-1.5 w-1.5 rounded-full bg-[#f97316] shrink-0"
      animate={{ opacity: [0.5, 1, 0.5], scale: [1, 1.25, 1] }}
      transition={{
        duration: 1.6,
        ease: "easeInOut",
        repeat: Infinity,
        repeatType: "loop",
      }}
    />
  );
}

export function StatusBadge({ variant, severity, label, children }: StatusBadgeProps) {
  const baseCls =
    "inline-flex items-center gap-1.5 rounded-sm font-mono text-[11px] font-medium px-2 py-0.5";

  if (variant === "severity") {
    const norm = normSeverity(severity ?? "low");
    const cls  = SEV_CLS[norm];
    const text = label ?? SEV_LABEL[norm];
    return (
      <span className={`${baseCls} ${cls}`} aria-label={`Severity: ${norm}`}>
        {text}
      </span>
    );
  }

  const cls  = VARIANT_CLS[variant] ?? VARIANT_CLS.neutral;
  const text = label ?? (typeof children === "string" ? children : VARIANT_LABEL[variant]);

  return (
    <span className={`${baseCls} ${cls}`}>
      {variant === "running" && <LiveDot />}
      {children ?? text}
    </span>
  );
}
