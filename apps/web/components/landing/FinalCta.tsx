"use client";

/**
 * Section 8 — Final CTA
 * Signature animation: ScrollSeal — thin teal SVG ring in corner that completes
 * its pathLength as you reach this section. "Contract signed" payoff.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { MagneticButton, Reveal } from "@/components/Motion";
import { ScrollSeal } from "@/components/landing/ScrollSeal";
import { listRuns } from "@/lib/api";

const ease = [0.22, 0.7, 0.25, 1] as [number, number, number, number];

export function FinalCta() {
  const reduced = useReducedMotion() ?? false;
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

  return (
    <section
      aria-labelledby="cta-heading"
      className="mx-auto max-w-wide px-5 sm:px-8"
      style={{ paddingTop: "clamp(80px, 12vw, 140px)", paddingBottom: "clamp(80px, 12vw, 140px)" }}
    >
      <div
        className="relative rounded-[var(--radius)] border border-line overflow-hidden"
        style={{
          background: "var(--bg-subtle)",
          padding: "clamp(40px, 6vw, 80px)",
        }}
      >
        {/* ScrollSeal — bottom-right corner payoff */}
        <div
          className="absolute bottom-6 right-6"
          aria-hidden="true"
        >
          <ScrollSeal size={52} />
        </div>

        {/* Faint teal accent line at top */}
        <motion.div
          className="absolute top-0 left-0 right-0"
          style={{ height: 2, background: "var(--accent)", opacity: 0.6 }}
          initial={reduced ? { scaleX: 1 } : { scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: reduced ? 0 : 0.8, ease }}
        />

        {/* Content */}
        <div style={{ maxWidth: "52ch" }}>
          <Reveal>
            <p className="label mb-5" id="cta-heading">Ready to inspect a run?</p>
          </Reveal>

          <Reveal delay={0.08}>
            <p
              className="h-display mb-5"
              style={{ fontSize: "clamp(28px, 4.5vw, 52px)", fontWeight: 700 }}
            >
              Watch the agents negotiate, conflict, and resolve.
            </p>
          </Reveal>

          <Reveal delay={0.14}>
            <p className="text-ink-2 mb-10 leading-relaxed" style={{ fontSize: 15, maxWidth: "46ch" }}>
              {societyRunId ? (
                <>
                  Open run <span className="font-mono">{societyRunId.slice(0, 14)}</span> — the full
                  society view: contract signed, tools brokered, disagreement detected,
                  Judge ruling, human approval gate.
                </>
              ) : (
                <>
                  Start a fresh checkout incident run to watch the contract, Tool Broker,
                  agent disagreement, Judge ruling, and human approval gate.
                </>
              )}
            </p>
          </Reveal>

          <motion.div
            className="flex flex-wrap items-center gap-4"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.45, delay: 0.2, ease }}
          >
            <MagneticButton>
              <Link
                href={negotiationHref}
                className="inline-flex items-center gap-1.5 bg-accent text-white rounded px-6 py-3 text-sm font-medium hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 transition-opacity"
              >
                {societyRunId ? "Watch a negotiation" : "Start a fresh run"} <span aria-hidden="true">→</span>
              </Link>
            </MagneticButton>

            <Link
              href="/evals"
              className="text-sm text-ink-2 hover:text-ink transition-colors underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 rounded"
            >
              Review eval results
            </Link>
          </motion.div>
        </div>

        {/* Footer credit */}
        <div className="mt-16 pt-8 border-t border-line">
          <p className="label" style={{ color: "var(--ink-4)" }}>
            Qwen Cloud Global AI Hackathon · Track 3: Agent Society · Alibaba Cloud
          </p>
        </div>
      </div>
    </section>
  );
}
