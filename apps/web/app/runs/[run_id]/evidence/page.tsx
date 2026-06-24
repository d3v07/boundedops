"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getRunEvidence } from "@/lib/api";
import {
  PageHeader,
  Tabs,
  EvidenceList,
  Section,
  LoadingState,
  ErrorState,
  EmptyState,
} from "@/components";
import { Reveal } from "@/components/Motion";
import type { EvidenceItem } from "@/types";

export default function RunEvidencePage() {
  const params = useParams<{ run_id: string }>();
  const runId = params.run_id;

  const [evidence, setEvidence] = useState<EvidenceItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getRunEvidence(runId)
      .then((ev) => { if (!cancelled) setEvidence(ev); })
      .catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [runId]);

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
        title="Evidence"
      />

      <Tabs tabs={tabs} className="mb-12" />

      {evidence === null && !error && (
        <LoadingState label="Loading evidence…" rows={4} />
      )}

      {error && <ErrorState message={error} />}

      {evidence !== null && evidence.length === 0 && !error && (
        <EmptyState
          title="No evidence recorded"
          message="No evidence items were collected during this run."
        />
      )}

      {evidence !== null && evidence.length > 0 && (
        <Reveal>
          <Section label="Agent-collected evidence">
            <EvidenceList evidence={evidence} />
          </Section>
        </Reveal>
      )}
    </div>
  );
}
