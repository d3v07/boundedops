import type { ReactNode } from "react";
import { LogoSpinner } from "@/components/Logo";

/* ── EmptyState ─────────────────────────────────────────────────────────── */

export interface EmptyStateProps {
  title: string;
  message?: string;
  action?: ReactNode;
}

export function EmptyState({ title, message, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
      <div
        aria-hidden="true"
        className="mb-4 flex h-9 w-9 items-center justify-center rounded bg-subtle"
      >
        <span className="font-mono text-[16px] text-ink-4">∅</span>
      </div>
      <p className="text-[15px] font-medium text-ink">{title}</p>
      {message && (
        <p className="mt-1.5 text-[13px] text-ink-3 max-w-xs leading-relaxed">
          {message}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ── LoadingState ───────────────────────────────────────────────────────── */

export interface LoadingStateProps {
  label?: string;
  rows?: number;
  spinner?: boolean;
}

function SkeletonRow({ opacity }: { opacity: number }) {
  return (
    <div
      aria-hidden="true"
      className="h-11 rounded bg-subtle animate-pulse"
      style={{ opacity }}
    />
  );
}

export function LoadingState({ label, rows = 3, spinner = false }: LoadingStateProps) {
  if (spinner) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={label ?? "Loading"}
        className="flex flex-col items-center justify-center py-10 gap-3"
      >
        <LogoSpinner label={label ?? "Loading…"} />
        {label && (
          <p className="font-mono text-[11px] text-ink-3">{label}</p>
        )}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      className="space-y-2"
    >
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonRow key={i} opacity={1 - i * 0.18} />
      ))}
      {label && (
        <p className="font-mono text-[11px] text-ink-3 pt-1">{label}</p>
      )}
      <span className="sr-only">{label ?? "Loading…"}</span>
    </div>
  );
}

/* ── ErrorState ─────────────────────────────────────────────────────────── */

export interface ErrorStateProps {
  message: string;
}

export function ErrorState({ message }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded bg-bad-soft px-4 py-3"
    >
      <span aria-hidden="true" className="mt-0.5 shrink-0 font-mono text-[13px] text-bad">
        ✕
      </span>
      <p className="text-[13px] text-bad leading-relaxed">{message}</p>
    </div>
  );
}
