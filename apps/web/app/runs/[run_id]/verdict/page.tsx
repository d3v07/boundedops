"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getRunVerdict, getRun } from "@/lib/api";
import {
  PageHeader,
  Tabs,
  VerdictSummary,
  Section,
  LoadingState,
  ErrorState,
  EmptyState,
} from "@/components";
import { ApprovalGate } from "@/components/ApprovalGate";
import { RolloutPanel } from "@/components/RolloutPanel";
import { Reveal } from "@/components/Motion";
import type { Verdict, Run } from "@/types";

export default function RunVerdictPage() {
  const params = useParams<{ run_id: string }>();
  const runId = params.run_id;

  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRun = useCallback(() => {
    return getRun(runId).then(setRun);
  }, [runId]);

  useEffect(() => {
    let cancelled = false;

    Promise.all([getRunVerdict(runId), getRun(runId)])
      .then(([v, r]) => {
        if (!cancelled) {
          setVerdict(v);
          setRun(r);
          setLoading(false);
        }
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setError(e.message);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [runId]);

  const refetchRun = useCallback(() => {
    fetchRun().catch(() => {});
  }, [fetchRun]);

  const tabs = [
    { href: `/runs/${runId}`, label: "Overview" },
    { href: `/runs/${runId}/contract`, label: "Contract" },
    { href: `/runs/${runId}/society`, label: "Society" },
    { href: `/runs/${runId}/evidence`, label: "Evidence" },
    { href: `/runs/${runId}/verdict`, label: "Verdict" },
  ];

  return (
    <div className="mx-auto max-w-wide px-5 sm:px-8 py-10">
      <PageHeader
        back={{ href: `/runs/${runId}`, label: "Run" }}
        eyebrow={runId}
        title="Verdict"
      />

      <Tabs tabs={tabs} className="mb-12" />

      {loading && <LoadingState label="Loading verdict…" rows={4} />}
      {error && <ErrorState message={error} />}

      {!loading && !error && !verdict && (
        <EmptyState
          title="Verdict not available"
          message="No verdict has been recorded for this run yet."
        />
      )}

      {!loading && !error && verdict && (
        <>
          <Reveal>
            <Section label="Final ruling">
              <VerdictSummary verdict={verdict} />
            </Section>
          </Reveal>

          <Reveal delay={0.1}>
            <Section label="Human approval">
              <ApprovalGate
                runId={runId}
                requiresApproval={!!verdict.requires_human_approval}
                approval={run?.approval ?? null}
                onDecision={refetchRun}
              />
              <div className="mt-4">
                <RolloutPanel
                  runId={runId}
                  requiresApproval={!!verdict.requires_human_approval}
                  approved={run?.approval?.decision === "approved"}
                  rollout={run?.rollout ?? []}
                  onChange={refetchRun}
                />
              </div>
            </Section>
          </Reveal>
        </>
      )}
    </div>
  );
}
