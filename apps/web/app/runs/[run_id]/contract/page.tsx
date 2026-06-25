"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getRunContract, getRunEvents } from "@/lib/api";
import {
  PageHeader,
  Tabs,
  ContractSummary,
  NegotiationTranscript,
  Section,
  Card,
  LoadingState,
  ErrorState,
  EmptyState,
} from "@/components";
import { Reveal } from "@/components/Motion";
import type { Contract, RunEvent, ContractNegotiatedPayload, ContractBudget } from "@/types";

type ContractView = {
  allowed_tools: string[];
  blocked_tools: string[];
  human_approval_required_for: string[];
  budget: ContractBudget;
};

const NEGOTIATION_EVENT_TYPES = new Set<string>([
  "contract_proposal",
  "amendment_granted",
  "amendment_denied",
  "contract_amended",
]);

function asContractPayload(p: Record<string, unknown>): ContractNegotiatedPayload | null {
  if (Array.isArray(p.allowed_tools) && Array.isArray(p.blocked_tools) && p.budget) {
    return p as unknown as ContractNegotiatedPayload;
  }
  return null;
}

// getRunContract returns the wrapper { contract_yaml, contract_json, status };
// the tool lists + budget live inside contract_json (a JSON object at runtime,
// though typed as string). Coerce it into the shape ContractSummary expects.
function toContractView(c: Contract | null): ContractView | null {
  const raw = c?.contract_json as unknown;
  let cj: Record<string, unknown> | null = null;
  if (raw && typeof raw === "object") cj = raw as Record<string, unknown>;
  else if (typeof raw === "string") {
    try { cj = JSON.parse(raw) as Record<string, unknown>; } catch { cj = null; }
  }
  if (cj && Array.isArray(cj.allowed_tools) && cj.budget) {
    return cj as unknown as ContractView;
  }
  return null;
}

export default function RunContractPage() {
  const params = useParams<{ run_id: string }>();
  const runId = params.run_id;

  const [contract, setContract] = useState<Contract | null>(null);
  const [eventContract, setEventContract] = useState<ContractNegotiatedPayload | null>(null);
  const [negotiationEvents, setNegotiationEvents] = useState<RunEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getRunContract(runId).catch(() => null),
      getRunEvents(runId).catch(() => [] as RunEvent[]),
    ]).then(([c, evs]) => {
      if (cancelled) return;
      if (c) setContract(c);
      const ce = evs.find((e) => e.event_type === "contract_negotiated");
      if (ce) {
        const cp = asContractPayload(ce.payload);
        if (cp) setEventContract(cp);
      }
      setNegotiationEvents(evs.filter((e) => NEGOTIATION_EVENT_TYPES.has(e.event_type)));
      setLoading(false);
    }).catch((e: Error) => {
      if (!cancelled) {
        setError(e.message);
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [runId]);

  const resolved: ContractView | null = toContractView(contract) ?? (eventContract ? {
    allowed_tools: eventContract.allowed_tools,
    blocked_tools: eventContract.blocked_tools,
    human_approval_required_for: eventContract.human_approval_required_for,
    budget: eventContract.budget,
  } : null);

  const tabs = [
    { href: `/runs/${runId}`,           label: "Overview"  },
    { href: `/runs/${runId}/contract`,  label: "Contract"  },
    { href: `/runs/${runId}/society`,   label: "Society"   },
    { href: `/runs/${runId}/evidence`,  label: "Evidence"  },
    { href: `/runs/${runId}/verdict`,   label: "Verdict"   },
  ];

  return (
    <div className="mx-auto max-w-wide px-5 sm:px-8 py-10">

      <PageHeader
        back={{ href: `/runs/${runId}`, label: "Run" }}
        eyebrow={runId}
        title="Contract"
      />

      <Tabs tabs={tabs} className="mb-12" />

      {loading && <LoadingState label="Loading contract…" rows={4} />}
      {error && <ErrorState message={error} />}

      {!loading && !error && !resolved && negotiationEvents.length === 0 && (
        <EmptyState
          title="Contract not available"
          message="Contract data has not been recorded for this run."
        />
      )}

      {!loading && !error && (resolved || negotiationEvents.length > 0) && (
        <div className="space-y-12">
          {negotiationEvents.length > 0 && (
            <Reveal>
              <Section label="Negotiation">
                <Card>
                  <NegotiationTranscript events={negotiationEvents} />
                </Card>
              </Section>
            </Reveal>
          )}

          {resolved && (
            <Reveal>
              <Section label="ARCL instrument">
                <Card>
                  <ContractSummary
                    contract={resolved}
                    yaml={contract?.contract_yaml ?? undefined}
                  />
                </Card>
              </Section>
            </Reveal>
          )}
        </div>
      )}
    </div>
  );
}
