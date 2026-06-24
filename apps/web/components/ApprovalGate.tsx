"use client";

import { useEffect, useState } from "react";
import { useReducedMotion, motion, AnimatePresence } from "framer-motion";
import { createApproval } from "@/lib/api";
import type { RunApproval } from "@/types";

export interface ApprovalGateProps {
  runId: string;
  requiresApproval: boolean;
  approval: RunApproval | null;
  onDecision?: () => void;
}

/* ── Inline icon primitives ───────────────────────────────────────────────── */

function CheckIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 13 13"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M2 7L5 10L11 3"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CrossIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M2 2L10 10M10 2L2 10"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function WarnIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 15 15"
      fill="none"
      aria-hidden="true"
      className="shrink-0 mt-0.5"
    >
      <path
        d="M6.59 1.5a1.05 1.05 0 0 1 1.82 0l5.5 9.5A1.05 1.05 0 0 1 12.99 13H2.01a1.05 1.05 0 0 1-.91-1.5l5.49-10Z"
        fill="currentColor"
        opacity="0.15"
      />
      <path
        d="M7.5 5.5v3.5M7.5 10.75h.01M6.59 1.5a1.05 1.05 0 0 1 1.82 0l5.5 9.5A1.05 1.05 0 0 1 12.99 13H2.01a1.05 1.05 0 0 1-.91-1.5l5.49-10Z"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ── Timestamp formatter ──────────────────────────────────────────────────── */

function formatTs(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/* ── State 1 — Already decided ────────────────────────────────────────────── */

interface DecidedViewProps {
  approval: RunApproval;
  reducedMotion: boolean;
}

function DecidedView({ approval, reducedMotion }: DecidedViewProps) {
  const approved = approval.decision === "approved";
  const pillCls = approved
    ? "bg-ok-soft text-ok"
    : "bg-bad-soft text-bad";

  return (
    <motion.div
      initial={reducedMotion ? {} : { opacity: 0, y: 4 }}
      animate={reducedMotion ? {} : { opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 0.7, 0.25, 1] }}
      className="flex flex-col gap-3"
    >
      {/* Outcome pill */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <span
          aria-label={`Decision: ${approval.decision}`}
          className={`inline-flex items-center gap-1.5 rounded-sm font-mono text-[11px] font-medium px-2 py-0.5 ${pillCls}`}
        >
          {approved ? <CheckIcon /> : <CrossIcon />}
          {approved ? "Approved" : "Rejected"}
        </span>

        {/* Timestamp */}
        <time
          dateTime={approval.created_at}
          className="font-mono text-[11px] text-ink-3 tnum"
        >
          {formatTs(approval.created_at)}
        </time>
      </div>

      {/* Reason (optional) */}
      {approval.reason && (
        <p className="text-[13px] text-ink-2 leading-relaxed border-l-2 border-line pl-3">
          <q>{approval.reason}</q>
        </p>
      )}
    </motion.div>
  );
}

/* ── State 2 — Needs decision ─────────────────────────────────────────────── */

interface PendingViewProps {
  runId: string;
  onDecision?: () => void;
  reducedMotion: boolean;
  onDecided: (a: RunApproval) => void;
}

function PendingView({ runId, onDecision, reducedMotion, onDecided }: PendingViewProps) {
  const [reason, setReason] = useState("");
  const [operatorName, setOperatorName] = useState("");
  const [operatorKey, setOperatorKey] = useState("");
  const [pending, setPending] = useState<"approved" | "rejected" | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Hydrate persisted identity after mount (localStorage is unavailable in SSR).
  useEffect(() => {
    setOperatorName(window.localStorage.getItem("bo_operator_name") || "");
    setOperatorKey(window.localStorage.getItem("bo_operator_key") || "");
  }, []);

  async function submit(decision: "approved" | "rejected") {
    const name = operatorName.trim();
    if (!name) return;
    window.localStorage.setItem("bo_operator_name", name);
    if (operatorKey.trim()) {
      window.localStorage.setItem("bo_operator_key", operatorKey.trim());
    }
    setPending(decision);
    setError(null);
    try {
      const result = await createApproval(runId, {
        decision,
        reason: reason.trim() || undefined,
      });
      onDecided(result);
      onDecision?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed. Try again.");
      setPending(null);
    }
  }

  const nameMissing = operatorName.trim() === "";
  const disabled = pending !== null;
  const labelId = `approval-reason-label-${runId}`;
  const nameLabelId = `approval-name-label-${runId}`;
  const keyLabelId = `approval-key-label-${runId}`;
  const errorId = `approval-error-${runId}`;

  return (
    <motion.div
      initial={reducedMotion ? {} : { opacity: 0, y: 4 }}
      animate={reducedMotion ? {} : { opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 0.7, 0.25, 1] }}
      className="rounded border border-warn/30 bg-warn-soft px-4 py-4 space-y-4"
      role="region"
      aria-label="Human approval required"
    >
      {/* Header */}
      <div className="flex items-start gap-2.5 text-warn">
        <WarnIcon />
        <div className="space-y-0.5 min-w-0">
          <p className="text-[14px] font-medium leading-snug">
            Human approval required
          </p>
          <p className="text-[13px] leading-snug opacity-80">
            This action changes production. Approve or reject before it proceeds.
          </p>
        </div>
      </div>

      <hr className="border-warn/20" />

      {/* Operator identity — recorded on the approval */}
      <div className="space-y-1.5">
        <label
          id={nameLabelId}
          htmlFor={`approval-name-${runId}`}
          className="label text-ink-3"
        >
          Your name (required)
        </label>
        <input
          id={`approval-name-${runId}`}
          type="text"
          aria-labelledby={nameLabelId}
          aria-required="true"
          value={operatorName}
          onChange={(e) => setOperatorName(e.target.value)}
          disabled={disabled}
          placeholder="e.g. alice"
          className={[
            "w-full rounded border bg-bg px-3 py-2",
            "font-mono text-[13px] text-ink leading-relaxed",
            "placeholder:text-ink-4",
            "border-line focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            "transition-colors duration-150",
          ].join(" ")}
        />
      </div>

      {/* Operator key — optional, only needed when the API enforces one */}
      <div className="space-y-1.5">
        <label
          id={keyLabelId}
          htmlFor={`approval-key-${runId}`}
          className="label text-ink-3"
        >
          Operator key (optional)
        </label>
        <input
          id={`approval-key-${runId}`}
          type="password"
          aria-labelledby={keyLabelId}
          value={operatorKey}
          onChange={(e) => setOperatorKey(e.target.value)}
          disabled={disabled}
          placeholder="Only if the API requires one"
          className={[
            "w-full rounded border bg-bg px-3 py-2",
            "font-mono text-[13px] text-ink leading-relaxed",
            "placeholder:text-ink-4",
            "border-line focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            "transition-colors duration-150",
          ].join(" ")}
        />
      </div>

      {/* Reason textarea */}
      <div className="space-y-1.5">
        <label
          id={labelId}
          htmlFor={`approval-textarea-${runId}`}
          className="label text-ink-3"
        >
          Reason / note (optional)
        </label>
        <textarea
          id={`approval-textarea-${runId}`}
          aria-labelledby={labelId}
          aria-describedby={error ? errorId : undefined}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={disabled}
          placeholder="Add context for the audit trail…"
          className={[
            "w-full resize-none rounded border bg-bg px-3 py-2",
            "font-mono text-[13px] text-ink leading-relaxed",
            "placeholder:text-ink-4",
            "border-line focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            "transition-colors duration-150",
          ].join(" ")}
        />
      </div>

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.p
            id={errorId}
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="text-[13px] text-bad leading-snug"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      {/* Action buttons */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => submit("approved")}
          disabled={disabled || nameMissing}
          aria-busy={pending === "approved"}
          className={[
            "inline-flex items-center gap-1.5 rounded px-4 py-2",
            "bg-accent text-white text-[13px] font-medium",
            "hover:bg-accent-ink active:scale-[0.98]",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            "transition-all duration-150",
          ].join(" ")}
        >
          {pending === "approved" ? (
            <span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <CheckIcon />
          )}
          {pending === "approved" ? "Approving…" : "Approve"}
        </button>

        <button
          type="button"
          onClick={() => submit("rejected")}
          disabled={disabled || nameMissing}
          aria-busy={pending === "rejected"}
          className={[
            "inline-flex items-center gap-1.5 rounded px-4 py-2",
            "border border-bad/40 bg-bg text-bad text-[13px] font-medium",
            "hover:bg-bad-soft active:scale-[0.98]",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bad",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            "transition-all duration-150",
          ].join(" ")}
        >
          {pending === "rejected" ? (
            <span className="h-3.5 w-3.5 rounded-full border-2 border-bad/30 border-t-bad animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <CrossIcon />
          )}
          {pending === "rejected" ? "Rejecting…" : "Reject"}
        </button>
      </div>

      {nameMissing && (
        <p className="text-[12px] text-ink-3 leading-snug">
          Enter your name to record who decided.
        </p>
      )}
    </motion.div>
  );
}

/* ── Main component ───────────────────────────────────────────────────────── */

export function ApprovalGate({
  runId,
  requiresApproval,
  approval: initialApproval,
  onDecision,
}: ApprovalGateProps) {
  const reducedMotion = useReducedMotion() ?? false;
  // Optimistic local state: once a decision is submitted we render the decided
  // view immediately without waiting for the parent to re-fetch.
  const [localApproval, setLocalApproval] = useState<RunApproval | null>(initialApproval);

  // State 1 — already decided
  if (localApproval) {
    return (
      <DecidedView
        approval={localApproval}
        reducedMotion={reducedMotion}
      />
    );
  }

  // State 2 — needs a decision
  if (requiresApproval) {
    return (
      <PendingView
        runId={runId}
        onDecision={onDecision}
        reducedMotion={reducedMotion}
        onDecided={setLocalApproval}
      />
    );
  }

  // State 3 — no approval needed
  return (
    <p className="text-[13px] text-ok leading-snug flex items-center gap-1.5">
      <CheckIcon />
      No human approval required for this action.
    </p>
  );
}
