"use client";

/**
 * IncidentTrace — a governed-execution trace (NOT a node graph, no glow/orbs).
 * Reads like a distributed-tracing / incident-command console: agent lanes, each
 * agent's tool calls stream as spans that are stamped ✓/✕ as they cross the Broker
 * gate, confidence bars fill, a conflict surfaces, the Judge resolves to a verdict.
 *
 * Phase machine: negotiate → investigate → conflict → resolve.
 *   hero variant loops; run variant plays once on scroll-in.
 *   prefers-reduced-motion → static resolved end-state.
 */

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, useInView } from "framer-motion";

/* ── Types (same shape as the old AgentSociety props) ───────────────────────── */

interface Hypothesis {
  agent: string;
  hypothesis: string;
  confidence: number;
}
interface Disagreement {
  detected: boolean;
  reason: string;
  max_confidence_gap: number;
}
interface Verdict {
  root_cause: string;
  rejected_hypotheses: string[];
  confidence: number;
}
interface TraceEvent {
  event_type: string;
  agent_name?: string | null;
  payload?: Record<string, unknown>;
}

export interface IncidentTraceProps {
  hypotheses?: Hypothesis[];
  disagreement?: Disagreement | null;
  verdict?: Verdict | null;
  events?: TraceEvent[];
  variant?: "hero" | "run";
  className?: string;
}

/* ── Lanes ──────────────────────────────────────────────────────────────────── */

const LANES = [
  { id: "incident_commander", label: "Commander", hex: "#8a6d3b" },
  { id: "evidence_agent", label: "Evidence", hex: "#2f6fb3" },
  { id: "dbre_agent", label: "DBRE", hex: "#2f8f6b" },
  { id: "code_agent", label: "Code", hex: "#7a5ba6" },
  { id: "risk_agent", label: "Risk", hex: "#b85c5c" },
  { id: "judge_agent", label: "Judge", hex: "#4b5563" },
];

const ACCENT = "#0f766e";
const ORANGE = "#f97316";

/* ── Demo data — variant="hero" (the checkout N+1 scenario) ─────────────────── */

type Span = { tool: string; allowed: boolean; reason?: string };

const DEMO_SPANS: Record<string, Span[]> = {
  incident_commander: [{ tool: "search_runbook", allowed: true }],
  evidence_agent: [
    { tool: "read_logs", allowed: true },
    { tool: "query_metrics", allowed: true },
  ],
  dbre_agent: [
    { tool: "query_metrics", allowed: true },
    { tool: "explain_query", allowed: true },
  ],
  code_agent: [
    { tool: "inspect_deploy_diff", allowed: true },
    { tool: "execute_rollback", allowed: false, reason: "production-changing — blocked by contract" },
  ],
  risk_agent: [],
  judge_agent: [],
};

const DEMO_AMENDMENTS = [
  { requester: "dbre_agent", label: "DBRE", value: "explain_query", granted: true },
  { requester: "code_agent", label: "Code", value: "execute_rollback", granted: false },
] as const;

const DEMO_HYPS: Hypothesis[] = [
  { agent: "evidence_agent", hypothesis: "Upstream payment timeout", confidence: 0.62 },
  { agent: "dbre_agent", hypothesis: "DB connection pool exhaustion", confidence: 0.81 },
  { agent: "code_agent", hypothesis: "N+1 query in checkout_summary deploy", confidence: 0.95 },
];

const DEMO_DIS: Disagreement = {
  detected: true,
  reason: "Upstream timeout vs N+1 query",
  max_confidence_gap: 0.33,
};

const DEMO_VERDICT: Verdict = {
  root_cause: "N+1 query in the checkout_summary deploy exhausted the DB pool",
  rejected_hypotheses: ["Upstream payment timeout"],
  confidence: 0.95,
};

/* ── Phase machine ──────────────────────────────────────────────────────────── */

type Phase = "negotiate" | "investigate" | "conflict" | "resolve";
const PHASES: Phase[] = ["negotiate", "investigate", "conflict", "resolve"];
const PHASE_MS: Record<Phase, number> = {
  negotiate: 1500,
  investigate: 3600,
  conflict: 2000,
  resolve: 2900,
};
const PHASE_LABEL: Record<Phase, string> = {
  negotiate: "Contract negotiated",
  investigate: "Investigating · brokered tool calls",
  conflict: "Disagreement detected",
  resolve: "Judge ruled · awaiting approval",
};

function usePhase(variant: "hero" | "run", reduced: boolean, inView: boolean): Phase {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (reduced) {
      setIdx(PHASES.length - 1);
      return;
    }
    if (variant === "run" && !inView) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const run = (i: number) => {
      setIdx(i);
      timer = setTimeout(() => {
        if (!active) return;
        if (i < PHASES.length - 1) run(i + 1);
        else if (variant === "hero") run(0);
      }, PHASE_MS[PHASES[i]]);
    };
    run(0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [variant, reduced, inView]);
  return PHASES[idx];
}

/* ── Data helpers ───────────────────────────────────────────────────────────── */

function matchAgent(laneId: string, name: string): boolean {
  const a = laneId.toLowerCase().replace(/_?agent$/, "");
  const b = (name || "").toLowerCase().replace(/_?agent$/, "");
  return a === b || a.includes(b) || b.includes(a);
}

function spansFromEvents(events: TraceEvent[]): Record<string, Span[]> {
  const map: Record<string, Span[]> = {};
  for (const e of events) {
    if (e.event_type !== "tool_call" && e.event_type !== "tool_blocked") continue;
    const tool = String(e.payload?.tool_name ?? "");
    if (!tool) continue;
    const lane = LANES.find((l) => matchAgent(l.id, e.agent_name ?? ""));
    if (!lane) continue;
    const allowed = e.event_type === "tool_call" && e.payload?.allowed !== false;
    const reason = String(e.payload?.blocked_reason ?? "");
    (map[lane.id] ??= []).push({ tool, allowed, reason: reason || undefined });
  }
  return map;
}

type ContractCfg = { calls: number; turns: number; allowed: number; blocked: number };
const FALLBACK_CFG: ContractCfg = { calls: 14, turns: 18, allowed: 6, blocked: 4 };

function contractFromEvents(events: TraceEvent[]): ContractCfg | null {
  const e = events.find((x) => x.event_type === "contract_negotiated");
  if (!e?.payload) return null;
  const p = e.payload;
  const budget = (p.budget ?? {}) as Record<string, unknown>;
  const allowed = Array.isArray(p.allowed_tools) ? p.allowed_tools.length : FALLBACK_CFG.allowed;
  const blocked = Array.isArray(p.blocked_tools) ? p.blocked_tools.length : FALLBACK_CFG.blocked;
  return {
    calls: Number(budget.max_tool_calls ?? FALLBACK_CFG.calls),
    turns: Number(budget.max_agent_turns ?? FALLBACK_CFG.turns),
    allowed,
    blocked,
  };
}

type Amendment = { requester: string; label: string; value: string; granted: boolean };

function laneLabel(requester: string): string {
  return LANES.find((l) => matchAgent(l.id, requester))?.label ?? requester;
}

function negotiationsFromEvents(events: TraceEvent[]): Amendment[] {
  const out: Amendment[] = [];
  for (const e of events) {
    if (e.event_type !== "amendment_granted" && e.event_type !== "amendment_denied") continue;
    const p = e.payload ?? {};
    const requester = String(p.requester ?? "");
    if (!requester) continue;
    out.push({
      requester,
      label: laneLabel(requester),
      value: String(p.value ?? p.target ?? ""),
      granted: e.event_type === "amendment_granted",
    });
  }
  return out;
}

function looseMatch(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (!x || !y) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const kw = new Set(x.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 4));
  return y
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .some((w) => w.length >= 4 && kw.has(w));
}

/* ── Component ──────────────────────────────────────────────────────────────── */

export function IncidentTrace({
  hypotheses,
  disagreement,
  verdict,
  events,
  variant = "run",
  className = "",
}: IncidentTraceProps) {
  const reduced = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const phase = usePhase(variant, reduced, inView);

  const isHero = variant === "hero";
  const hyps = (isHero ? DEMO_HYPS : hypotheses) ?? [];
  const dis = (isHero ? DEMO_DIS : disagreement) ?? null;
  const ver = (isHero ? DEMO_VERDICT : verdict) ?? null;
  const spans = isHero ? DEMO_SPANS : spansFromEvents(events ?? []);
  const cfg = isHero ? FALLBACK_CFG : contractFromEvents(events ?? []) ?? FALLBACK_CFG;
  const amendments: readonly Amendment[] = isHero
    ? DEMO_AMENDMENTS
    : negotiationsFromEvents(events ?? []);

  const pIdx = PHASES.indexOf(phase);
  const showSpans = pIdx >= 1; // investigate+
  const showBars = pIdx >= 1;
  const showConflict = pIdx >= 2 && !!dis?.detected; // conflict+
  const showVerdict = pIdx >= 3 && !!ver; // resolve

  // confidence + fate per lane
  const laneData = LANES.map((lane) => {
    const h = hyps.find((x) => matchAgent(lane.id, x.agent));
    let fate: "accepted" | "rejected" | "neutral" = "neutral";
    if (h && ver) {
      if (looseMatch(h.hypothesis, ver.root_cause)) fate = "accepted";
      else if (ver.rejected_hypotheses.some((r) => looseMatch(h.hypothesis, r))) fate = "rejected";
    }
    return { ...lane, claim: h?.hypothesis ?? "", confidence: h?.confidence ?? 0, fate, spans: spans[lane.id] ?? [] };
  });

  // conflicting pair = the two claimants with the biggest confidence gap
  const claimants = laneData.filter((l) => l.confidence > 0);
  let conflictIds = new Set<string>();
  if (dis?.detected && claimants.length >= 2) {
    let best: [string, string] = [claimants[0].id, claimants[1].id];
    let gap = -1;
    for (let i = 0; i < claimants.length; i++)
      for (let j = i + 1; j < claimants.length; j++) {
        const g = Math.abs(claimants[i].confidence - claimants[j].confidence);
        if (g > gap) {
          gap = g;
          best = [claimants[i].id, claimants[j].id];
        }
      }
    conflictIds = new Set(best);
  }
  const gapPct = Math.round((dis?.max_confidence_gap ?? 0) * 100);

  const t = (d: number) => (reduced ? { duration: 0 } : { duration: 0.4, delay: d, ease: [0.16, 1, 0.3, 1] as const });

  return (
    <div ref={ref} className={`w-full font-mono ${className}`} aria-label="Live incident trace">
      {/* Contract config strip */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-line pb-3 mb-4 text-[10.5px] text-ink-3">
        <span className="text-ink-2">
          <span className="text-ink-4">CONTRACT</span> arcl/v1
        </span>
        <span>
          <span className="text-ink-4">BUDGET</span> {cfg.calls} calls · {cfg.turns} turns
        </span>
        <span>
          <span className="text-ok">● ALLOWED</span> {cfg.allowed}
        </span>
        <span>
          <span style={{ color: ORANGE }}>● BLOCKED</span> {cfg.blocked}
        </span>
        <span className="ml-auto tabular-nums">{PHASE_LABEL[phase]}</span>
      </div>

      {/* Negotiation beat — agents propose amendments, arbiter grants/denies */}
      {amendments.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pb-3 mb-1 text-[10.5px]">
          <span className="text-[8.5px] tracking-[0.12em] text-ink-4">AMENDMENTS</span>
          {amendments.map((a, i) => (
            <motion.span
              key={`${a.requester}-${a.value}-${i}`}
              title={
                a.granted
                  ? `${a.label} requested ${a.value} — granted by arbiter`
                  : `${a.label} requested ${a.value} — denied by arbiter`
              }
              className="inline-flex items-center gap-1.5 tabular-nums"
              style={{ color: a.granted ? "var(--ink-3)" : ORANGE }}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={t(0.15 + i * 0.12)}
            >
              <span style={{ color: a.granted ? "var(--ink-2)" : ORANGE }}>{a.label}</span>
              <span className="text-ink-4">→</span>
              <span>{a.value}</span>
              <span style={{ color: a.granted ? ACCENT : ORANGE }}>{a.granted ? "✓" : "✕"}</span>
            </motion.span>
          ))}
        </div>
      )}

      {/* Lanes */}
      <div className="relative">
        {laneData.map((lane, i) => {
          const inConflict = showConflict && conflictIds.has(lane.id);
          const dim = showVerdict && lane.fate === "rejected";
          return (
            <div
              key={lane.id}
              className="relative flex items-center gap-3 py-2.5 border-b border-line/60 last:border-0"
              style={{ opacity: dim ? 0.45 : 1, transition: "opacity .4s ease" }}
            >
              {/* Label cell */}
              <div className="w-[124px] shrink-0">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ background: inConflict ? ORANGE : lane.hex }}
                  />
                  <span
                    className="text-[11px] tracking-wide"
                    style={{ color: inConflict ? ORANGE : "var(--ink-2)" }}
                  >
                    {lane.label}
                  </span>
                  {showVerdict && lane.fate === "accepted" && (
                    <span className="text-[9px] text-ok">✓</span>
                  )}
                </div>
                {/* confidence bar */}
                <div className="mt-1 h-[3px] w-full rounded-full bg-sunken overflow-hidden">
                  <motion.div
                    className="h-full rounded-full origin-left"
                    style={{ background: inConflict ? ORANGE : lane.hex }}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: showBars ? lane.confidence : 0 }}
                    transition={t(0.1 + i * 0.05)}
                  />
                </div>
              </div>

              {/* Broker gate */}
              <div className="relative shrink-0 self-stretch flex items-center">
                <motion.span
                  className="block w-px self-stretch"
                  style={{ background: inConflict ? ORANGE : "var(--border-strong)" }}
                  animate={{ opacity: showSpans ? 1 : 0.4 }}
                />
                {i === 0 && (
                  <span className="absolute -top-[2px] left-1/2 -translate-x-1/2 -translate-y-full whitespace-nowrap text-[8.5px] tracking-[0.12em] text-ink-4">
                    BROKER
                  </span>
                )}
              </div>

              {/* Track — tool-call spans (past the broker) */}
              <div className="flex flex-1 flex-wrap items-center gap-1.5 min-h-[20px]">
                {lane.spans.map((s, j) => (
                  <motion.span
                    key={`${lane.id}-${j}`}
                    title={s.allowed ? `${s.tool} — allowed by broker` : `${s.tool} — blocked${s.reason ? `: ${s.reason}` : " by broker"}`}
                    className="inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[10px] leading-none"
                    style={
                      s.allowed
                        ? { borderColor: "var(--border)", color: "var(--ink-3)", background: "var(--bg)" }
                        : { borderColor: `${ORANGE}66`, color: ORANGE, background: `${ORANGE}10` }
                    }
                    initial={{ opacity: 0, x: -8 }}
                    animate={showSpans ? { opacity: 1, x: 0 } : { opacity: 0, x: -8 }}
                    transition={t(0.2 + i * 0.08 + j * 0.18)}
                  >
                    {s.tool}
                    <span style={{ color: s.allowed ? ACCENT : ORANGE }}>{s.allowed ? "✓" : "✕"}</span>
                  </motion.span>
                ))}
                {lane.spans.length === 0 && showSpans && (
                  <span className="text-[10px] text-ink-4">
                    {lane.id === "judge_agent" || lane.id === "risk_agent" ? "no tools — reasons only" : ""}
                  </span>
                )}
                {inConflict && (
                  <motion.span
                    className="ml-auto rounded-[5px] px-1.5 py-0.5 text-[9.5px] tabular-nums"
                    style={{ background: `${ORANGE}14`, color: ORANGE }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={t(0.1)}
                  >
                    Δ {gapPct}%
                  </motion.span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Disagreement line */}
      {showConflict && (
        <motion.div
          className="mt-3 flex items-center gap-2 text-[10.5px]"
          style={{ color: ORANGE }}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={t(0.1)}
        >
          <span className="tracking-[0.1em]">DISAGREEMENT</span>
          <span className="text-ink-3">{dis?.reason}</span>
        </motion.div>
      )}

      {/* Verdict + approval */}
      <motion.div
        className="mt-4 rounded-[var(--radius-sm)] border border-line bg-subtle px-4 py-3"
        initial={{ opacity: 0, y: 8 }}
        animate={showVerdict ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
        transition={t(0.1)}
        style={{ pointerEvents: showVerdict ? "auto" : "none" }}
      >
        <div className="flex items-baseline gap-2">
          <span className="text-[9px] tracking-[0.12em] text-ink-4">VERDICT</span>
          {ver && (
            <span className="tabular-nums text-[10px]" style={{ color: ACCENT }}>
              {Math.round((ver.confidence ?? 0) * 100)}%
            </span>
          )}
        </div>
        <p className="mt-1 font-sans text-[13px] leading-snug text-ink">{ver?.root_cause}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px]"
            style={{ background: `${ORANGE}14`, color: ORANGE }}
          >
            <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ background: ORANGE }} />
            HUMAN APPROVAL REQUIRED
          </span>
          {ver?.rejected_hypotheses?.[0] && (
            <span className="text-[10px] text-ink-4 line-through">{ver.rejected_hypotheses[0]}</span>
          )}
        </div>
      </motion.div>

      {/* Phase progress */}
      <div className="mt-3 h-[2px] w-full rounded-full bg-sunken overflow-hidden">
        <motion.div
          className="h-full rounded-full origin-left"
          style={{ background: ACCENT }}
          animate={{ scaleX: (pIdx + 1) / PHASES.length }}
          transition={{ duration: reduced ? 0 : 0.5, ease: "easeOut" }}
        />
      </div>

      {/* sr-only narration */}
      <p className="sr-only" aria-live="polite">
        {showVerdict && ver
          ? `Judge ruled: ${ver.root_cause}. Human approval required.`
          : phase === "negotiate" && amendments.length > 0
            ? `Contract negotiated. ${amendments.filter((a) => a.granted).length} amendments granted, ${amendments.filter((a) => !a.granted).length} denied.`
            : PHASE_LABEL[phase]}
      </p>
    </div>
  );
}
