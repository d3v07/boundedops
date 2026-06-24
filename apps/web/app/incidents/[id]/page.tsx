"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { getIncident, createRun } from "@/lib/api";
import type { Incident } from "@/types";
import {
  PageHeader,
  Section,
  Card,
  StatusBadge,
  LoadingState,
  ErrorState,
} from "@/components";
import { Stagger, StaggerItem, MagneticButton } from "@/components/Motion";

/* ── Helpers ──────────────────────────────────────────────────────────────── */

type SevNorm = "critical" | "high" | "medium" | "low";

function normSev(raw: string): SevNorm {
  const s = (raw ?? "").toLowerCase().trim();
  if (s === "critical" || s === "sev1") return "critical";
  if (s === "high"     || s === "sev2") return "high";
  if (s === "medium"   || s === "sev3") return "medium";
  return "low";
}

// SEV1/critical/high → society; SEV3/medium/low → baseline
function recommended(severity: string): "society" | "baseline" {
  const n = normSev(severity);
  return n === "critical" || n === "high" ? "society" : "baseline";
}

// Left-border accent color matched to design tokens
const SEV_BORDER: Record<SevNorm, string> = {
  critical: "border-l-bad",
  high:     "border-l-bad",
  medium:   "border-l-warn",
  low:      "border-l-line",
};

/* ── Page ─────────────────────────────────────────────────────────────────── */

export default function IncidentPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const incidentId = params.id;

  const [incident, setIncident] = useState<Incident | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [launching, setLaunching] = useState<"society" | "baseline" | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getIncident(incidentId)
      .then((inc) => { if (!cancelled) setIncident(inc); })
      .catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [incidentId]);

  async function handleRun(mode: "society" | "baseline") {
    setLaunching(mode);
    setLaunchError(null);
    try {
      const run = await createRun({ incident_id: incidentId, mode });
      router.push(`/runs/${run.run_id}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to create run";
      setLaunchError(msg);
      setLaunching(null);
    }
  }

  const isDisabled = launching !== null;

  return (
    <div className="mx-auto max-w-prose px-5 sm:px-8 py-12">
      {!incident && !error && (
        <LoadingState label="Loading incident…" rows={4} />
      )}

      {error && <ErrorState message={error} />}

      {incident && (() => {
        const sevNorm = normSev(incident.severity);
        const rec = recommended(incident.severity);
        const borderCls = SEV_BORDER[sevNorm];

        return (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            {/* Header: title + severity badge */}
            <PageHeader
              back={{ href: "/dashboard", label: "Dashboard" }}
              eyebrow={`${incident.id} · ${incident.service}`}
              title={incident.title}
              action={
                <StatusBadge variant="severity" severity={incident.severity} />
              }
            />

            {/* Symptoms — colored left-border signals severity */}
            <Section label="Symptoms" className="mb-10">
              <div
                className={`border-l-2 pl-4 ${borderCls}`}
                aria-label={`Symptoms — severity ${sevNorm}`}
              >
                {incident.payload.symptoms.length === 0 ? (
                  <p className="text-[13px] text-ink-3">No symptoms recorded.</p>
                ) : (
                  <Stagger gap={0.07}>
                    <ul
                      className="divide-y divide-line text-[13px]"
                      role="list"
                    >
                      {incident.payload.symptoms.map((s, i) => (
                        <StaggerItem key={i}>
                          <div className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                            <span
                              aria-hidden="true"
                              className="shrink-0 font-mono text-[10px] text-ink-3 pt-[3px] select-none tabular-nums"
                            >
                              {String(i + 1).padStart(2, "0")}
                            </span>
                            <span className="text-ink-2 leading-relaxed">{s}</span>
                          </div>
                        </StaggerItem>
                      ))}
                    </ul>
                  </Stagger>
                )}
              </div>
            </Section>

            {/* Run selector */}
            <Section label="Run" className="space-y-4">
              {launchError && (
                <ErrorState message={launchError} />
              )}

              {/* 2-col grid, stacks on mobile */}
              <Stagger gap={0.08}>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-4"
                  role="group"
                  aria-label="Select run mode"
                >
                  {/* Society */}
                  <StaggerItem>
                    <RunCard
                      title="Society"
                      descriptor="6 agents · contract · judge"
                      mode="society"
                      recommended={rec === "society"}
                      disabled={isDisabled}
                      active={launching === "society"}
                      onRun={handleRun}
                    />
                  </StaggerItem>

                  {/* Baseline */}
                  <StaggerItem>
                    <RunCard
                      title="Baseline"
                      descriptor="1 agent · same contract · no society"
                      mode="baseline"
                      recommended={rec === "baseline"}
                      disabled={isDisabled}
                      active={launching === "baseline"}
                      onRun={handleRun}
                    />
                  </StaggerItem>
                </div>
              </Stagger>
            </Section>
          </motion.div>
        );
      })()}
    </div>
  );
}

/* ── RunCard ──────────────────────────────────────────────────────────────── */

interface RunCardProps {
  title: string;
  descriptor: string;
  mode: "society" | "baseline";
  recommended: boolean;
  disabled: boolean;
  active: boolean;
  onRun: (mode: "society" | "baseline") => void;
}

function RunCard({
  title,
  descriptor,
  mode,
  recommended,
  disabled,
  active,
  onRun,
}: RunCardProps) {
  return (
    <Card>
      <div className="space-y-4">
        <div>
          <div className="flex items-center justify-between gap-2 min-h-[22px]">
            <p className="text-[16px] font-semibold text-ink font-display">
              {title}
            </p>
            {recommended && <StatusBadge variant="ok" label="Recommended" />}
          </div>
          <p className="text-[12px] text-ink-3 font-mono mt-0.5">{descriptor}</p>
        </div>

        <MagneticButton className="w-full">
          <button
            type="button"
            onClick={() => onRun(mode)}
            disabled={disabled}
            aria-busy={active}
            aria-label={`Run ${title.toLowerCase()} mode`}
            className="w-full bg-accent text-white rounded px-4 py-2.5 text-[13px] font-medium hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent transition-opacity"
          >
            {active ? "Starting…" : `Run ${title.toLowerCase()} →`}
          </button>
        </MagneticButton>
      </div>
    </Card>
  );
}
