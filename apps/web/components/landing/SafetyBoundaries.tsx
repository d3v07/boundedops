"use client";

/**
 * Section 7 — Safety boundaries
 * Signature animation: calm slow blur-fade-in of three boundary badges.
 * Restraint is the argument.
 */

import { motion, useReducedMotion } from "framer-motion";
import { Reveal } from "@/components/Motion";

interface BoundaryBadge {
  id: string;
  title: string;
  desc: string;
  icon: string; // single char / short SVG label
}

const BOUNDARIES: BoundaryBadge[] = [
  {
    id: "contract",
    title: "Contract",
    desc: "Every agent signs authority, budget, and tool rights before the run begins. No capability is assumed — all is declared and logged.",
    icon: "◻",
  },
  {
    id: "broker",
    title: "Tool Broker",
    desc: "No agent may invoke a tool directly. Every call routes through the Broker, which gates on contract terms and charges the budget.",
    icon: "◈",
  },
  {
    id: "approval",
    title: "Human approval",
    desc: "Production writes — rollbacks, scaling, deletions — surface a blocking banner. The run cannot proceed until a human confirms.",
    icon: "◎",
  },
];

const ease = [0.22, 0.7, 0.25, 1] as [number, number, number, number];

export function SafetyBoundaries() {
  const reduced = useReducedMotion() ?? false;

  return (
    <section
      aria-labelledby="safety-heading"
      className="mx-auto max-w-wide px-5 sm:px-8"
      style={{ paddingTop: "clamp(64px, 9vw, 112px)", paddingBottom: "clamp(48px, 7vw, 96px)" }}
    >
      <Reveal>
        <p className="label mb-3" id="safety-heading">Safety boundaries</p>
        <p className="h-display mb-4" style={{ fontSize: "clamp(22px, 3.5vw, 36px)", maxWidth: "36ch" }}>
          Three layers. Each one independent.
        </p>
        <p className="text-ink-2 mb-16" style={{ fontSize: 15, maxWidth: "48ch" }}>
          A single layer being bypassed does not compromise the system.
          Agents that exhaust the budget cannot reach the Broker.
          Agents that pass the Broker cannot write to production without a human.
        </p>
      </Reveal>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        {BOUNDARIES.map(({ id, title, desc, icon }, i) => (
          <motion.div
            key={id}
            className="flex flex-col gap-4 p-6 rounded-[var(--radius)] border border-line"
            style={{ background: "var(--bg)" }}
            initial={reduced ? { opacity: 1 } : { opacity: 0, filter: "blur(6px)" }}
            whileInView={{ opacity: 1, filter: "blur(0px)" }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{
              duration: reduced ? 0 : 0.7,
              delay: reduced ? 0 : i * 0.14,
              ease,
            }}
          >
            {/* Icon */}
            <div
              className="flex items-center justify-center w-10 h-10 rounded-[var(--radius-sm)] border border-line"
              style={{ background: "var(--accent-soft)" }}
              aria-hidden="true"
            >
              <span
                style={{
                  color: "var(--accent)",
                  fontSize: 18,
                  fontFamily: "var(--font-mono)",
                  lineHeight: 1,
                }}
              >
                {icon}
              </span>
            </div>

            {/* Content */}
            <div className="flex flex-col gap-1.5">
              <p className="font-display font-semibold text-ink" style={{ fontSize: 15 }}>
                {title}
              </p>
              <p className="text-ink-2 leading-relaxed" style={{ fontSize: 13 }}>
                {desc}
              </p>
            </div>

            {/* Layer marker */}
            <div className="mt-auto pt-4 border-t border-line">
              <span className="label" style={{ fontSize: 9 }}>Layer {i + 1} of 3</span>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
