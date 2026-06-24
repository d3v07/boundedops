"use client";

import { useState } from "react";
import { useReducedMotion, motion, AnimatePresence } from "framer-motion";
import { createRollout } from "@/lib/api";
import type { RunRollout } from "@/types";

export interface RolloutPanelProps {
  runId: string;
  requiresApproval: boolean;
  approved: boolean;
  rollout: RunRollout[];
  onChange?: () => void;
}

/* ── Icon primitives ─────────────────────────────────────────────────────── */

function CheckIcon({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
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

function DotIcon() {
  return (
    <svg
      width="7"
      height="7"
      viewBox="0 0 7 7"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="3.5" cy="3.5" r="2.5" fill="currentColor" />
    </svg>
  );
}

/* ── Timestamp formatter ─────────────────────────────────────────────────── */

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

/* ── Step indicator ──────────────────────────────────────────────────────── */

type StepState = "done" | "active" | "pending";

interface StepProps {
  label: string;
  state: StepState;
  isLast?: boolean;
}

function Step({ label, state, isLast }: StepProps) {
  const dotCls =
    state === "done"
      ? "bg-ok text-white"
      : state === "active"
      ? "bg-accent text-white"
      : "bg-bg-sunken text-ink-3 border border-line";

  const labelCls =
    state === "done"
      ? "text-ok"
      : state === "active"
      ? "text-accent font-medium"
      : "text-ink-3";

  return (
    <div className="flex items-center gap-1.5">
      <div
        className={`inline-flex items-center justify-center rounded-full w-5 h-5 ${dotCls}`}
        aria-hidden="true"
      >
        {state === "done" ? <CheckIcon size={10} /> : <DotIcon />}
      </div>
      <span className={`label text-[10px] ${labelCls}`}>{label}</span>
      {!isLast && (
        <div className="w-6 h-px bg-line mx-1 shrink-0" aria-hidden="true" />
      )}
    </div>
  );
}

/* ── Spinner ─────────────────────────────────────────────────────────────── */

function Spinner({ color = "white" }: { color?: string }) {
  const cls =
    color === "white"
      ? "border-white/40 border-t-white"
      : "border-accent/30 border-t-accent";
  return (
    <span
      className={`h-3.5 w-3.5 rounded-full border-2 animate-spin shrink-0 ${cls}`}
      aria-hidden="true"
    />
  );
}

/* ── Stage row ───────────────────────────────────────────────────────────── */

interface StageRowProps {
  label: string;
  record: RunRollout | undefined;
  runId: string;
  stage: "sandbox" | "production";
  disabled: boolean;
  locked: boolean;
  lockedReason?: string;
  primary?: boolean;
  onChange?: () => void;
  reducedMotion: boolean;
}

function StageRow({
  label,
  record,
  runId,
  stage,
  disabled,
  locked,
  lockedReason,
  primary,
  onChange,
  reducedMotion,
}: StageRowProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorId = `rollout-error-${runId}-${stage}`;

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await createRollout(runId, { stage });
      onChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (record) {
    return (
      <motion.div
        initial={reducedMotion ? {} : { opacity: 0, y: 3 }}
        animate={reducedMotion ? {} : { opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 0.7, 0.25, 1] }}
        className="flex flex-col gap-1.5"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-ok text-[13px] font-medium">
            <CheckIcon />
            {stage === "sandbox" ? "Sandbox passed" : "Deployed to production"}
          </span>
          <time
            dateTime={record.created_at}
            className="font-mono text-[11px] text-ink-3 tnum"
          >
            {formatTs(record.created_at)}
          </time>
        </div>
        {record.detail && (
          <p className="font-mono text-[12px] text-ink-2 leading-relaxed border-l-2 border-line pl-3">
            {record.detail}
          </p>
        )}
      </motion.div>
    );
  }

  if (locked) {
    return (
      <p className="text-[13px] text-ink-3 leading-snug">
        {lockedReason ?? "Complete the previous stage first."}
      </p>
    );
  }

  const btnCls = primary
    ? [
        "inline-flex items-center gap-1.5 rounded px-4 py-2",
        "bg-accent text-white text-[13px] font-medium",
        "hover:bg-accent-ink active:scale-[0.98]",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        "transition-all duration-150",
      ].join(" ")
    : [
        "inline-flex items-center gap-1.5 rounded px-4 py-2",
        "border border-line bg-bg text-ink text-[13px] font-medium",
        "hover:bg-bg-subtle active:scale-[0.98]",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        "transition-all duration-150",
      ].join(" ");

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={run}
        disabled={disabled || busy}
        aria-busy={busy}
        aria-describedby={error ? errorId : undefined}
        className={btnCls}
      >
        {busy ? (
          <Spinner color={primary ? "white" : "accent"} />
        ) : (
          <DotIcon />
        )}
        {busy
          ? stage === "sandbox"
            ? "Running sandbox…"
            : "Deploying…"
          : label}
      </button>

      <AnimatePresence>
        {error && (
          <motion.p
            id={errorId}
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.15 }}
            className="text-[12px] text-bad leading-snug"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Main component ──────────────────────────────────────────────────────── */

export function RolloutPanel({
  runId,
  requiresApproval,
  approved,
  rollout,
  onChange,
}: RolloutPanelProps) {
  const reducedMotion = useReducedMotion() ?? false;

  if (!requiresApproval) return null;

  const sandboxRecord = rollout.find((r) => r.stage === "sandbox");
  const productionRecord = rollout.find((r) => r.stage === "production");
  const sandboxPassed = !!sandboxRecord && sandboxRecord.status === "passed";

  // Step indicator states
  const approvalStep: StepState = approved ? "done" : "active";
  const sandboxStep: StepState = sandboxPassed
    ? "done"
    : approved
    ? "active"
    : "pending";
  const productionStep: StepState =
    !!productionRecord && productionRecord.status === "passed"
      ? "done"
      : sandboxPassed
      ? "active"
      : "pending";

  return (
    <motion.div
      initial={reducedMotion ? {} : { opacity: 0, y: 4 }}
      animate={reducedMotion ? {} : { opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 0.7, 0.25, 1] }}
      className="rounded border border-line bg-bg-subtle px-4 py-4 space-y-4"
      aria-label="Staged rollout"
    >
      {/* Header + step indicator */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="label text-ink-3">Staged rollout</p>
        <div
          className="flex items-center gap-0.5 flex-wrap"
          role="list"
          aria-label="Rollout stages"
        >
          <div role="listitem">
            <Step label="Approval" state={approvalStep} />
          </div>
          <div role="listitem">
            <Step label="Sandbox" state={sandboxStep} />
          </div>
          <div role="listitem">
            <Step label="Production" state={productionStep} isLast />
          </div>
        </div>
      </div>

      <hr className="border-line" />

      {/* Locked — awaiting approval */}
      {!approved && (
        <p className="text-[13px] text-ink-3 leading-snug">
          Staged rollout unlocks once the change is approved above.
        </p>
      )}

      {/* Unlocked — show stages */}
      {approved && (
        <div className="space-y-5">
          {/* Sandbox */}
          <div className="space-y-1.5">
            <p className="label text-[10px] text-ink-3">Stage 1 — Sandbox</p>
            <StageRow
              label="Run in sandbox"
              record={sandboxRecord}
              runId={runId}
              stage="sandbox"
              disabled={false}
              locked={false}
              primary={false}
              onChange={onChange}
              reducedMotion={reducedMotion}
            />
          </div>

          {/* Production */}
          <div className="space-y-1.5">
            <p className="label text-[10px] text-ink-3">Stage 2 — Production</p>
            <StageRow
              label="Deploy to production"
              record={productionRecord}
              runId={runId}
              stage="production"
              disabled={false}
              locked={!sandboxPassed}
              lockedReason="Run the sandbox stage first."
              primary
              onChange={onChange}
              reducedMotion={reducedMotion}
            />
          </div>
        </div>
      )}
    </motion.div>
  );
}
