"use client";

/**
 * Section 1 — Hero
 * Signature animation: TextReveal word-stagger on the headline.
 * AgentSociety variant="hero" autoplays below the headline.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { TextReveal, MagneticButton } from "@/components/Motion";
import { IncidentTrace } from "@/components/IncidentTrace";
import { BlueprintGrid } from "@/components/landing/BlueprintGrid";
import { listRuns } from "@/lib/api";

const ease = [0.22, 0.7, 0.25, 1] as [number, number, number, number];

export function Hero() {
  const reduced = useReducedMotion();
  const [societyRunId, setSocietyRunId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listRuns()
      .then((runs) => {
        if (cancelled) return;
        const society = runs.filter((r) => r.mode === "society");
        const completed = society.filter((r) => r.status === "completed");
        const pool = completed.length > 0 ? completed : society;
        const latest = [...pool].sort((a, b) =>
          (b.completed_at ?? "").localeCompare(a.completed_at ?? ""),
        )[0];
        if (latest) setSocietyRunId(latest.id);
      })
      .catch(() => null);
    return () => { cancelled = true; };
  }, []);

  const negotiationHref = societyRunId
    ? `/runs/${societyRunId}/society`
    : "/incidents/inc_checkout_001";
  const negotiationLabel = societyRunId
    ? "Watch a negotiation"
    : "Start a live Society run";

  return (
    <section
      aria-labelledby="hero-headline"
      className="relative overflow-hidden"
      style={{ paddingTop: "clamp(28px, 4vw, 52px)", paddingBottom: "clamp(48px, 7vw, 96px)" }}
    >
      {/* Blueprint grid — sits behind everything */}
      <BlueprintGrid />

      <div className="relative mx-auto max-w-wide px-5 sm:px-8">
        {/* Headline — TextReveal word stagger */}
        <h1
          id="hero-headline"
          className="h-display"
          style={{ fontSize: "clamp(38px, 6.5vw, 76px)", fontWeight: 700, maxWidth: "18ch" }}
        >
          <TextReveal
            text="Agents earn the right to touch production."
            delay={0.06}
          />
        </h1>

        {/* Sub-line */}
        <motion.p
          className="mt-6 text-ink-2 leading-relaxed"
          style={{ fontSize: "clamp(15px, 1.8vw, 17px)", maxWidth: "50ch" }}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.55, ease }}
        >
          A governed multi-agent runtime where every tool call is brokered, every
          authority is contracted, and production changes require a human.
        </motion.p>

        {/* CTAs */}
        <motion.div
          className="mt-10 flex flex-wrap items-center gap-4"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.7, ease }}
        >
          <MagneticButton>
            <Link
              href={negotiationHref}
              className="inline-flex items-center gap-1.5 bg-accent text-white rounded px-5 py-2.5 text-sm font-medium hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 transition-opacity"
            >
              {negotiationLabel} <span aria-hidden="true">→</span>
            </Link>
          </MagneticButton>

          <MagneticButton>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 border border-line rounded px-5 py-2.5 text-sm font-medium text-ink-2 hover:text-ink hover:border-line-strong transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              Open the dashboard <span aria-hidden="true">→</span>
            </Link>
          </MagneticButton>
        </motion.div>

        {/* AgentSociety hero visual */}
        <motion.div
          className="mt-16 sm:mt-20"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.85, ease }}
          role="presentation"
        >
          <div
            className="relative rounded-[var(--radius)] border border-line overflow-hidden"
            style={{
              background: "var(--bg)",
              boxShadow: "0 1px 3px rgba(0,0,0,0.05), 0 12px 40px -6px rgba(0,0,0,0.07)",
            }}
          >
            {/* Window chrome */}
            <div className="flex items-center gap-2 px-4 py-3 border-b border-line bg-subtle">
              <span className="w-3 h-3 rounded-full bg-sunken border border-line" aria-hidden="true" />
              <span className="w-3 h-3 rounded-full bg-sunken border border-line" aria-hidden="true" />
              <span className="w-3 h-3 rounded-full bg-sunken border border-line" aria-hidden="true" />
              <span className="ml-3 label">BoundedOps · Live Incident Trace</span>
              {/* Orange LIVE indicator — the one live accent */}
              <span
                className="ml-auto flex items-center gap-1.5"
                aria-hidden="true"
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: "#f97316",
                    display: "inline-block",
                  }}
                />
                <span className="label" style={{ color: "#f97316", opacity: 0.85 }}>RUNNING</span>
              </span>
            </div>

            {/* The live trace */}
            <div className="px-4 py-4 sm:px-6 sm:py-5">
              <IncidentTrace variant="hero" />
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
