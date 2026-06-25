import type {
  RunEvent,
  AmendmentRequest,
  AmendmentDecisionPayload,
  ContractAmendedPayload,
} from "@/types";

export interface NegotiationTranscriptProps {
  events: RunEvent[];
}

const NEGOTIATION_TYPES = new Set([
  "contract_proposal",
  "amendment_granted",
  "amendment_denied",
  "contract_amended",
]);

function decidedByLabel(decidedBy: string): string {
  if (decidedBy === "safety_floor") return "safety floor";
  if (decidedBy === "arbiter_llm") return "arbiter";
  return decidedBy;
}

function ProposalRow({ request }: { request: AmendmentRequest }) {
  return (
    <li className="text-[13px] text-ink-2 leading-snug">
      <span className="text-ink">{request.requester}</span> requests{" "}
      <span className="font-mono text-[11px] bg-subtle rounded-sm px-1.5 py-0.5">
        {request.value}
      </span>
      {request.rationale ? (
        <span className="text-ink-3"> → {request.rationale}</span>
      ) : null}
    </li>
  );
}

function DecisionRow({
  decision,
  granted,
}: {
  decision: AmendmentDecisionPayload;
  granted: boolean;
}) {
  const chipCls = granted ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad";
  const reasonCls = granted ? "text-ok/75" : "text-bad/75";
  const verdict = granted ? "granted" : "denied";

  return (
    <li className="flex items-start gap-2.5 text-[13px] leading-snug">
      <span
        className={`${granted ? "text-ok" : "text-bad"} shrink-0 pt-px`}
        aria-hidden="true"
      >
        {granted ? "✓" : "✕"}
      </span>
      <div className="min-w-0">
        <span className="text-ink-2">
          requested{" "}
          <span
            className={`${chipCls} rounded-sm font-mono text-[11px] px-1.5 py-0.5`}
          >
            {decision.value}
          </span>{" "}
          for{" "}
          <span className="font-mono text-[11px] text-ink-2">
            {decision.target}
          </span>{" "}
          — <span className="font-medium">{verdict}</span>
        </span>
        {decision.decided_by ? (
          <span className="ml-1.5 font-mono text-[11px] text-ink-3">
            · {decidedByLabel(decision.decided_by)}
          </span>
        ) : null}
        {decision.reason ? (
          <p className={`mt-0.5 text-[12px] ${reasonCls}`}>{decision.reason}</p>
        ) : null}
      </div>
    </li>
  );
}

export function NegotiationTranscript({ events }: NegotiationTranscriptProps) {
  const negotiationEvents = events.filter((e) =>
    NEGOTIATION_TYPES.has(e.event_type),
  );

  if (negotiationEvents.length === 0) return null;

  const proposals = negotiationEvents
    .filter((e) => e.event_type === "contract_proposal")
    .flatMap((e) => {
      const requests = (e.payload as { requests?: unknown }).requests;
      return Array.isArray(requests) ? (requests as AmendmentRequest[]) : [];
    });

  const decisions = negotiationEvents
    .filter(
      (e) =>
        e.event_type === "amendment_granted" ||
        e.event_type === "amendment_denied",
    )
    .map((e) => ({
      granted: e.event_type === "amendment_granted",
      payload: e.payload as unknown as AmendmentDecisionPayload,
    }));

  const amended = negotiationEvents.find(
    (e) => e.event_type === "contract_amended",
  );
  const summary = amended
    ? (amended.payload as unknown as ContractAmendedPayload)
    : null;

  return (
    <div className="space-y-5">
      {proposals.length > 0 && (
        <div className="space-y-2">
          <p className="label">Proposed</p>
          <ul className="space-y-1">
            {proposals.map((request, i) => (
              <ProposalRow key={i} request={request} />
            ))}
          </ul>
        </div>
      )}

      {decisions.length > 0 && (
        <div className="space-y-2">
          <p className="label">Decisions</p>
          <ul className="space-y-2">
            {decisions.map((d, i) => (
              <DecisionRow key={i} decision={d.payload} granted={d.granted} />
            ))}
          </ul>
        </div>
      )}

      {summary && (
        <p className="text-[13px] text-ink-2 leading-snug border-t border-line pt-3">
          <span className="font-medium text-ink">
            {summary.amendments_applied}
          </span>{" "}
          {summary.amendments_applied === 1 ? "amendment" : "amendments"} applied
          {summary.summary ? (
            <span className="text-ink-3"> — {summary.summary}</span>
          ) : null}
        </p>
      )}
    </div>
  );
}
