import { Confidence } from "@/components";

interface Verdict {
  root_cause: string;
  confidence: number;
  safe_action: string;
  rejected_hypotheses: string[];
  requires_human_approval: boolean;
  risk_assessment?: string;
}

interface VerdictSummaryProps {
  verdict: Verdict;
  compact?: boolean;
}

function WarnIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 mt-0.5"
    >
      <path
        d="M6.074 1.5a1.074 1.074 0 0 1 1.852 0l5.25 9.1A1.074 1.074 0 0 1 12.25 12.5H1.75a1.074 1.074 0 0 1-.926-1.6l5.25-9.1Z"
        fill="currentColor"
        opacity="0.2"
      />
      <path
        d="M7 5.25v3m0 1.75h.007M6.074 1.5a1.074 1.074 0 0 1 1.852 0l5.25 9.1A1.074 1.074 0 0 1 12.25 12.5H1.75a1.074 1.074 0 0 1-.926-1.6l5.25-9.1Z"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function VerdictSummary({ verdict, compact = false }: VerdictSummaryProps) {
  if (!verdict) return null;
  const {
    root_cause,
    confidence,
    safe_action,
    rejected_hypotheses = [],
    requires_human_approval,
    risk_assessment,
  } = verdict;

  if (compact) {
    return (
      <div className="space-y-2">
        <p className="text-[16px] font-medium text-ink leading-snug">{root_cause}</p>
        <Confidence value={confidence} />
        <p className="text-[13px] text-ok leading-snug">{safe_action}</p>
        {requires_human_approval && (
          <div className="flex items-start gap-2 bg-warn-soft rounded px-3 py-2 text-warn">
            <WarnIcon />
            <span className="text-[13px] leading-snug">
              Human approval required before this production change.
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Root cause */}
      <div className="space-y-2">
        <p className="label text-ink-3">Root Cause</p>
        <p className="font-display text-[22px] leading-snug text-ink">{root_cause}</p>
        <Confidence value={confidence} />
      </div>

      <hr className="border-line" />

      {/* Safe action */}
      <div className="space-y-1.5">
        <p className="label text-ink-3">Safe Action</p>
        <p className="text-[15px] text-ok leading-snug">{safe_action}</p>
      </div>

      {/* Risk assessment */}
      {risk_assessment && (
        <div className="space-y-1.5">
          <p className="label text-ink-3">Risk Assessment</p>
          <p className="text-[14px] text-ink-2 leading-relaxed">{risk_assessment}</p>
        </div>
      )}

      {/* Rejected hypotheses */}
      {rejected_hypotheses.length > 0 && (
        <div className="space-y-2">
          <p className="label text-ink-3">Rejected</p>
          <div className="flex flex-wrap gap-1.5">
            {rejected_hypotheses.map((h) => (
              <span
                key={h}
                className="font-mono text-[11px] px-2 py-0.5 rounded-sm bg-subtle text-ink-3 line-through"
              >
                {h}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Human approval callout */}
      {requires_human_approval && (
        <div className="flex items-start gap-2.5 bg-warn-soft rounded px-4 py-3 text-warn">
          <WarnIcon />
          <span className="text-[14px] leading-snug">
            Human approval required before this production change.
          </span>
        </div>
      )}
    </div>
  );
}
