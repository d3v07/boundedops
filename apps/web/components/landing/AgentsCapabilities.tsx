"use client";

/**
 * Section 3 — Three agents (capabilities)
 * Signature animation: Stagger SpotlightCards, each card's icon draws via pathLength.
 */

import { motion, useReducedMotion } from "framer-motion";
import { Stagger, StaggerItem, SpotlightCard, Reveal } from "@/components/Motion";

interface AgentCard {
  id: string;
  title: string;
  role: string;
  desc: string;
  iconPath: string;
  viewBox: string;
}

const AGENTS: AgentCard[] = [
  {
    id: "investigator",
    title: "Investigator agents",
    role: "Evidence · DBRE · Code",
    desc: "Gather evidence, query read-only DB replicas, and inspect code. Every tool call is charged against the contract budget and logged in the Broker.",
    iconPath: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01",
    viewBox: "0 0 24 24",
  },
  {
    id: "risk",
    title: "Risk agent",
    role: "Risk assessment",
    desc: "Scores proposed remediation actions against blast radius, downtime probability, and contract-allowed risk threshold. Blocks execution when limits are exceeded.",
    iconPath: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
    viewBox: "0 0 24 24",
  },
  {
    id: "judge",
    title: "Judge agent",
    role: "Arbitration · Verdict",
    desc: "When investigator hypotheses diverge beyond the contract's allowed confidence gap, the Judge arbitrates. Verdict is logged, rejected hypotheses are marked, and the run continues.",
    iconPath: "M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3",
    viewBox: "0 0 24 24",
  },
];

function AgentIcon({ path, viewBox, reduced }: { path: string; viewBox: string; reduced: boolean }) {
  return (
    <div
      style={{
        width: 36,
        height: 36,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: "var(--radius-sm)",
        background: "var(--accent-soft)",
      }}
      aria-hidden="true"
    >
      <svg
        viewBox={viewBox}
        width={20}
        height={20}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <motion.path
          d={path}
          initial={{ pathLength: reduced ? 1 : 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true, margin: "-40px" }}
          transition={{ duration: reduced ? 0 : 0.9, ease: [0.22, 0.7, 0.25, 1], delay: 0.2 }}
        />
      </svg>
    </div>
  );
}

export function AgentsCapabilities() {
  const reduced = useReducedMotion() ?? false;

  return (
    <section
      aria-labelledby="agents-heading"
      className="mx-auto max-w-wide px-5 sm:px-8"
      style={{ paddingTop: "clamp(64px, 9vw, 112px)", paddingBottom: "clamp(48px, 7vw, 96px)" }}
    >
      <Reveal>
        <p className="label mb-3" id="agents-heading">Agent roles</p>
        <p
          className="h-display mb-12"
          style={{ fontSize: "clamp(22px, 3.5vw, 36px)", maxWidth: "40ch" }}
        >
          Distinct capabilities. Shared contract.
        </p>
      </Reveal>

      <Stagger className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {AGENTS.map(({ id, title, role, desc, iconPath, viewBox }) => (
          <StaggerItem key={id}>
            <SpotlightCard className="h-full p-6 flex flex-col gap-5">
              <AgentIcon path={iconPath} viewBox={viewBox} reduced={reduced} />

              <div className="flex flex-col gap-1.5 flex-1">
                <p className="font-display font-semibold text-ink" style={{ fontSize: 15 }}>
                  {title}
                </p>
                <p className="label mb-1">{role}</p>
                <p className="text-ink-2 leading-relaxed" style={{ fontSize: 13 }}>
                  {desc}
                </p>
              </div>
            </SpotlightCard>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}
