import Link from "next/link";
import { EmptyState } from "@/components/StateComponents";

export function isRunNotFoundError(message: string | null): boolean {
  return !!message && message.includes("API 404") && message.includes("run '");
}

export function RunNotFoundState({ runId }: { runId: string }) {
  return (
    <EmptyState
      title="Run no longer available"
      message={`Run ${runId} is not present on this deployment. Start a fresh Society run from the canonical checkout incident.`}
      action={
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/incidents/inc_checkout_001"
            className="inline-flex items-center gap-1.5 bg-accent text-white rounded px-4 py-2 text-sm font-medium hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 transition-opacity"
          >
            Start fresh run <span aria-hidden="true">→</span>
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 border border-line rounded px-4 py-2 text-sm font-medium text-ink-2 hover:text-ink hover:border-line-strong transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          >
            Back to dashboard
          </Link>
        </div>
      }
    />
  );
}
