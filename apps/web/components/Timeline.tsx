"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Collapsible, Confidence } from "@/components";

/* ── Inline types (not imported from types/index.ts) ───────────────────── */

type RunEventType =
  | "run_started"
  | "contract_negotiated"
  | "task_division"
  | "agent_message"
  | "agent_claim"
  | "tool_call"
  | "tool_blocked"
  | "disagreement"
  | "risk_assessment"
  | "verdict"
  | "run_completed";

interface RunEvent {
  sequence: number;
  event_type: RunEventType;
  agent_name: string;
  payload: Record<string, unknown>;
}

export interface TimelineProps {
  events: RunEvent[];
  className?: string;
}

/* ── Phase definitions ──────────────────────────────────────────────────── */

type Phase = "negotiation" | "investigation" | "resolution";

const PHASE_LABELS: Record<Phase, string> = {
  negotiation:   "Negotiation",
  investigation: "Investigation",
  resolution:    "Resolution",
};

const PHASE_ORDER: Phase[] = ["negotiation", "investigation", "resolution"];

const EVENT_PHASE: Record<RunEventType, Phase> = {
  run_started:          "negotiation",
  contract_negotiated:  "negotiation",
  task_division:        "negotiation",
  agent_message:        "investigation",
  agent_claim:          "investigation",
  tool_call:            "investigation",
  tool_blocked:         "investigation",
  disagreement:         "resolution",
  risk_assessment:      "resolution",
  verdict:              "resolution",
  run_completed:        "resolution",
};

/* ── Human event labels ─────────────────────────────────────────────────── */

const EVENT_LABEL: Record<RunEventType, string> = {
  run_started:          "Run started",
  contract_negotiated:  "Contract negotiated",
  task_division:        "Task division",
  agent_message:        "Message",
  agent_claim:          "Claim",
  tool_call:            "Tool call",
  tool_blocked:         "Tool blocked",
  disagreement:         "Disagreement",
  risk_assessment:      "Risk assessed",
  verdict:              "Verdict",
  run_completed:        "Run completed",
};

/* ── Payload string extractors (avoid type imports) ────────────────────── */

function str(payload: Record<string, unknown>, key: string): string | null {
  const v = payload[key];
  return typeof v === "string" && v.length > 0 ? v : null;
}

function num(payload: Record<string, unknown>, key: string): number | null {
  const v = payload[key];
  return typeof v === "number" ? v : null;
}

/* ── Row animation variants ─────────────────────────────────────────────── */

const rowVariants = {
  hidden:  { opacity: 0, y: 6 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.04, duration: 0.2, ease: [0.22, 0.7, 0.25, 1] as const },
  }),
};

const rowVariantsReduced = {
  hidden:  { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.001 } },
};

/* ── Single event row ───────────────────────────────────────────────────── */

interface RowProps {
  event: RunEvent;
  index: number;
  reduced: boolean;
}

function EventRow({ event, index, reduced }: RowProps) {
  const { event_type, agent_name, sequence, payload } = event;

  const label   = EVENT_LABEL[event_type] ?? event_type;
  const isBlocked     = event_type === "tool_blocked";
  const isToolCall    = event_type === "tool_call";
  const isDisagreement = event_type === "disagreement";
  const isClaim       = event_type === "agent_claim";
  const isVerdict     = event_type === "verdict";

  const toolName       = str(payload, "tool_name");
  const blockedReason  = str(payload, "blocked_reason") ?? str(payload, "reason");
  const disagreeReason = str(payload, "reason");
  const rootCause      = str(payload, "root_cause");
  const claimText      = str(payload, "claim");
  const confidence     = num(payload, "confidence");

  const variants = reduced ? rowVariantsReduced : rowVariants;

  return (
    <motion.div
      custom={index}
      variants={variants}
      initial="hidden"
      animate="visible"
      className="flex items-start gap-3 px-3 py-2 rounded-sm hover:bg-subtle transition-colors"
    >
      {/* Sequence number */}
      <span
        className="font-mono text-[11px] text-ink-3 tabular-nums shrink-0 w-7 pt-px select-none"
        aria-label={`Event ${sequence}`}
      >
        #{String(sequence).padStart(3, "0")}
      </span>

      {/* Agent name */}
      <span className="text-[13px] text-ink-2 truncate shrink-0 w-28 pt-px">
        {agent_name}
      </span>

      {/* Label + inline details */}
      <div className="flex-1 min-w-0">
        {/* Primary label */}
        <span
          className={[
            "text-[13px] font-medium",
            isBlocked      ? "text-bad"  : "",
            isDisagreement ? "text-warn" : "",
            isToolCall     ? "text-ok"   : "",
            !isBlocked && !isDisagreement && !isToolCall ? "text-ink" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {isToolCall && (
            <span className="mr-1.5 text-ok" aria-hidden="true">✓</span>
          )}
          {isBlocked && (
            <span className="mr-1.5 text-bad" aria-hidden="true">✕</span>
          )}
          {label}
          {isToolCall && toolName ? (
            <span className="ml-1.5 font-mono text-[12px] text-ok font-normal">{toolName}</span>
          ) : null}
          {isBlocked && toolName ? (
            <span className="ml-1.5 font-mono text-[12px] text-bad font-normal">{toolName}</span>
          ) : null}
        </span>

        {/* Blocked reason */}
        {isBlocked && blockedReason && (
          <p className="mt-0.5 text-[12px] text-bad/75 leading-snug">{blockedReason}</p>
        )}

        {/* Disagreement reason */}
        {isDisagreement && disagreeReason && (
          <p className="mt-0.5 text-[12px] text-warn/80 leading-snug">{disagreeReason}</p>
        )}

        {/* Verdict root cause */}
        {isVerdict && rootCause && (
          <p className="mt-0.5 text-[12px] text-ink-2 leading-snug">{rootCause}</p>
        )}

        {/* Claim text + confidence bar */}
        {isClaim && claimText && (
          <p className="mt-0.5 text-[12px] text-ink-2 leading-snug">{claimText}</p>
        )}
        {isClaim && confidence !== null && (
          <div className="mt-1.5 max-w-[200px]">
            <Confidence value={confidence} />
          </div>
        )}
      </div>
    </motion.div>
  );
}

/* ── Phase section (Collapsible wrapper) ────────────────────────────────── */

interface PhaseSectionProps {
  phase: Phase;
  events: RunEvent[];
  defaultOpen: boolean;
  reduced: boolean;
}

function PhaseSection({ phase, events, defaultOpen, reduced }: PhaseSectionProps) {
  return (
    <Collapsible
      summary={
        <span className="label tracking-widest">{PHASE_LABELS[phase]}</span>
      }
      count={events.length}
      defaultOpen={defaultOpen}
    >
      <div className="mt-0.5">
        {events.map((e, i) => (
          <EventRow key={e.sequence} event={e} index={i} reduced={reduced} />
        ))}
      </div>
    </Collapsible>
  );
}

/* ── Main component ─────────────────────────────────────────────────────── */

export function Timeline({ events = [], className = "" }: TimelineProps) {
  const reduced = useReducedMotion() ?? false;

  // Group events by phase
  const phaseGroups = PHASE_ORDER.reduce<Record<Phase, RunEvent[]>>(
    (acc, phase) => ({ ...acc, [phase]: [] }),
    {} as Record<Phase, RunEvent[]>,
  );

  for (const event of events) {
    const phase = EVENT_PHASE[event.event_type] ?? "investigation";
    phaseGroups[phase].push(event);
  }

  // Latest non-empty phase = the last phase in order that has events
  const latestNonEmptyPhase = PHASE_ORDER.slice()
    .reverse()
    .find((p) => phaseGroups[p].length > 0);

  if (events.length === 0) {
    return (
      <p className="font-mono text-[12px] text-ink-3 py-4 text-center">
        No events yet
      </p>
    );
  }

  return (
    <div className={`divide-y divide-line ${className}`} aria-label="Run event timeline">
      {PHASE_ORDER.map((phase) => {
        const phaseEvents = phaseGroups[phase];
        if (phaseEvents.length === 0) return null;

        return (
          <div key={phase} className="py-1">
            <PhaseSection
              phase={phase}
              events={phaseEvents}
              defaultOpen={phase === latestNonEmptyPhase}
              reduced={reduced}
            />
          </div>
        );
      })}
    </div>
  );
}
