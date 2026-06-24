"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Collapsible } from "@/components";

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

interface BrokerLogProps {
  events: RunEvent[];
  className?: string;
}

function isBlocked(event: RunEvent): boolean {
  if (event.event_type === "tool_blocked") return true;
  if (event.event_type === "tool_call" && event.payload.allowed === false) return true;
  return false;
}

function getToolName(payload: Record<string, unknown>): string {
  return typeof payload.tool_name === "string" ? payload.tool_name : "unknown";
}

function getBlockedReason(payload: Record<string, unknown>): string {
  if (typeof payload.blocked_reason === "string") return payload.blocked_reason;
  if (typeof payload.reason === "string") return payload.reason;
  return "";
}

/* ── Row animation variants ─────────────────────────────────────────────────── */

const rowVariants = {
  hidden: { opacity: 0, y: 6 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.04, duration: 0.22, ease: [0.22, 0.7, 0.25, 1] as const },
  }),
};

const rowVariantsReduced = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.001 } },
};

/* ── Orange flash keyframes for blocked rows ───────────────────────────────── */
// A one-time subtle background flash: transparent → orange/10 → transparent
const blockedFlashVariants = {
  hidden: { opacity: 0, y: 6, backgroundColor: "transparent" },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    backgroundColor: ["transparent", "rgba(249,115,22,0.1)", "transparent"],
    transition: {
      delay: i * 0.04,
      duration: 0.22,
      ease: [0.22, 0.7, 0.25, 1] as const,
      backgroundColor: {
        delay: i * 0.04 + 0.1,
        duration: 0.55,
        times: [0, 0.35, 1],
        ease: "easeOut",
      },
    },
  }),
};

const blockedFlashVariantsReduced = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.001 } },
};

export function BrokerLog({ events = [], className }: BrokerLogProps) {
  const reduced = useReducedMotion() ?? false;

  const toolEvents = events.filter(
    (e) => e.event_type === "tool_call" || e.event_type === "tool_blocked"
  );

  const allowedCount = toolEvents.filter((e) => !isBlocked(e)).length;
  const blockedCount = toolEvents.filter((e) => isBlocked(e)).length;
  const totalCount = toolEvents.length;

  return (
    <div className={className}>
      {totalCount > 0 && (
        <p className="mb-1 text-[13px] text-ink-3">
          <span className="font-mono text-ok">{allowedCount}</span>
          <span> allowed · </span>
          <span className="font-mono text-bad">{blockedCount}</span>
          <span> blocked</span>
        </p>
      )}

      <Collapsible summary="Tool calls" count={totalCount} defaultOpen={false}>
        {totalCount === 0 ? (
          <p className="font-mono text-[13px] text-ink-3">No tool calls recorded</p>
        ) : (
          <ul className="mt-0.5">
            {toolEvents.map((event, i) => {
              const blocked = isBlocked(event);
              const toolName = getToolName(event.payload);
              const reason = blocked ? getBlockedReason(event.payload) : "";

              const variants = blocked
                ? (reduced ? blockedFlashVariantsReduced : blockedFlashVariants)
                : (reduced ? rowVariantsReduced : rowVariants);

              return (
                <motion.li
                  key={event.sequence}
                  custom={i}
                  variants={variants}
                  initial="hidden"
                  animate="visible"
                  className="flex items-start gap-3 border-b border-line last:border-0 -mx-2 px-2 py-1.5 rounded-sm hover:bg-subtle transition-colors"
                >
                  <span
                    aria-hidden="true"
                    className={`mt-px shrink-0 text-[13px] leading-none ${blocked ? "text-bad" : "text-ok"}`}
                  >
                    {blocked ? "✕" : "✓"}
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-[13px] text-ink-2 truncate">{event.agent_name}</span>
                      <span className="font-mono text-[12px] text-ink truncate">{toolName}</span>
                    </div>

                    {blocked ? (
                      <p className="mt-0.5 text-[11px] text-bad leading-snug">
                        {reason || "blocked"}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-ok leading-snug">allowed</p>
                    )}
                  </div>
                </motion.li>
              );
            })}
          </ul>
        )}
      </Collapsible>
    </div>
  );
}
