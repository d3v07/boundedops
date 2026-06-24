"use client";

/**
 * Section 5 — Tool Broker gating
 * Signature animation: a request token travels an SVG path toward the Broker;
 * the gate opens teal (allow) or flashes orange once (deny: execute_rollback ✕).
 * Token via offsetDistance 0%→100% along a CSS offset-path.
 * Visceral proof: "agents never call tools directly."
 */

import { useRef, useState, useEffect, useCallback } from "react";
import {
  motion,
  useReducedMotion,
  useInView,
  animate,
} from "framer-motion";
import { Reveal } from "@/components/Motion";

/* ── Types ────────────────────────────────────────────────────────────────── */

type GateState = "idle" | "traveling" | "allowed" | "denied";

interface RequestScenario {
  agent: string;
  tool: string;
  outcome: "allow" | "deny";
  reason: string;
}

const SCENARIOS: RequestScenario[] = [
  {
    agent: "Evidence",
    tool: "read_logs",
    outcome: "allow",
    reason: "within budget · read-only",
  },
  {
    agent: "DBRE",
    tool: "query_db_replica",
    outcome: "allow",
    reason: "whitelisted · replica only",
  },
  {
    agent: "Code",
    tool: "execute_rollback",
    outcome: "deny",
    reason: "blocked by contract",
  },
  {
    agent: "Risk",
    tool: "read_k8s_status",
    outcome: "allow",
    reason: "within budget · read-only",
  },
];

/* ── SVG path definition ──────────────────────────────────────────────────── */
// Viewbox: 0 0 500 220
// Agent node at (60, 110), Broker at (440, 110)
// Gentle arc path going agent → broker

const AGENT_X = 60;
const AGENT_Y = 110;
const BROKER_X = 440;
const BROKER_Y = 110;
const PATH_D = `M${AGENT_X},${AGENT_Y} C160,${AGENT_Y - 50} 340,${BROKER_Y - 50} ${BROKER_X},${BROKER_Y}`;

/* ── Token component ─────────────────────────────────────────────────────── */

function Token({
  progress,
  outcome,
}: {
  progress: number; // 0 to 1
  outcome: "allow" | "deny";
  reduced?: boolean;
}) {
  // Compute position along the cubic bezier at `progress`
  function bezierPoint(t: number) {
    const x =
      (1 - t) ** 3 * AGENT_X +
      3 * (1 - t) ** 2 * t * 160 +
      3 * (1 - t) * t ** 2 * 340 +
      t ** 3 * BROKER_X;
    const y =
      (1 - t) ** 3 * AGENT_Y +
      3 * (1 - t) ** 2 * t * (AGENT_Y - 50) +
      3 * (1 - t) * t ** 2 * (BROKER_Y - 50) +
      t ** 3 * BROKER_Y;
    return { x, y };
  }

  const { x, y } = bezierPoint(Math.min(1, Math.max(0, progress)));
  const color = outcome === "allow" ? "var(--accent)" : "#f97316";

  return (
    <motion.circle
      cx={x}
      cy={y}
      r={7}
      fill={color}
      initial={{ opacity: 0 }}
      animate={{ opacity: progress > 0 && progress < 1.05 ? 1 : 0 }}
      transition={{ duration: 0.2 }}
      aria-hidden="true"
    />
  );
}

/* ── Gate visual ─────────────────────────────────────────────────────────── */

function GateIndicator({ state, reduced }: { state: GateState; reduced: boolean }) {
  const isAllow = state === "allowed";
  const isDeny = state === "denied";

  return (
    <motion.g transform={`translate(${BROKER_X}, ${BROKER_Y})`}>
      {/* Broker ring */}
      <motion.circle
        r={28}
        fill="var(--bg)"
        stroke={isDeny ? "#f97316" : isAllow ? "var(--accent)" : "var(--border)"}
        strokeWidth={isDeny ? 2 : 1.5}
        animate={{
          scale: isDeny && !reduced ? [1, 1.12, 1] : isAllow ? 1.04 : 1,
        }}
        transition={{ duration: isDeny ? 0.3 : 0.4, ease: [0.22, 0.7, 0.25, 1] as [number, number, number, number] }}
        style={{ transformOrigin: `${BROKER_X}px ${BROKER_Y}px` }}
        aria-hidden="true"
      />

      {/* Deny flash — orange ring pulse, once */}
      {isDeny && !reduced && (
        <motion.circle
          r={36}
          fill="none"
          stroke="#f97316"
          strokeWidth={1}
          initial={{ opacity: 0.7, scale: 1 }}
          animate={{ opacity: 0, scale: 1.4 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          style={{ transformOrigin: "0px 0px" }}
          aria-hidden="true"
        />
      )}

      {/* Broker label */}
      <text
        textAnchor="middle"
        fontSize={8}
        fontFamily="var(--font-mono)"
        letterSpacing="0.06em"
        fill={isAllow ? "var(--accent)" : isDeny ? "#f97316" : "var(--ink-3)"}
        dy="-5"
        style={{ userSelect: "none", transition: "fill 0.3s ease" }}
        aria-hidden="true"
      >
        TOOL
      </text>
      <text
        textAnchor="middle"
        fontSize={8}
        fontFamily="var(--font-mono)"
        letterSpacing="0.06em"
        fill={isAllow ? "var(--accent)" : isDeny ? "#f97316" : "var(--ink-3)"}
        dy="6"
        style={{ userSelect: "none", transition: "fill 0.3s ease" }}
        aria-hidden="true"
      >
        BROKER
      </text>

      {/* Gate icon */}
      {(isAllow || isDeny) && (
        <text
          textAnchor="middle"
          fontSize={10}
          dy={22}
          fill={isAllow ? "var(--ok)" : "#f97316"}
          aria-hidden="true"
        >
          {isAllow ? "✓" : "✕"}
        </text>
      )}
    </motion.g>
  );
}

/* ── Main component ───────────────────────────────────────────────────────── */

export function ToolBrokerGating() {
  const reduced = useReducedMotion() ?? false;
  const svgRef = useRef<SVGSVGElement>(null);
  const inView = useInView(svgRef, { once: false, margin: "-100px" });

  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [gateState, setGateState] = useState<GateState>("idle");
  const [tokenProgress, setTokenProgress] = useState(0);

  const scenario = SCENARIOS[scenarioIdx];

  const runScenario = useCallback(() => {
    if (reduced) return;
    setGateState("traveling");
    setTokenProgress(0);

    const ctrl = animate(0, 1, {
      duration: 1.4,
      ease: [0.22, 0.7, 0.25, 1] as [number, number, number, number],
      onUpdate: (v) => setTokenProgress(v),
      onComplete: () => {
        setGateState(scenario.outcome === "allow" ? "allowed" : "denied");
        // Reset and move to next scenario after a pause
        setTimeout(() => {
          setGateState("idle");
          setTokenProgress(0);
          setScenarioIdx((prev) => (prev + 1) % SCENARIOS.length);
        }, 1800);
      },
    });

    return () => ctrl.stop();
  }, [reduced, scenario.outcome]);

  // Auto-run when in view
  useEffect(() => {
    if (!inView || reduced || gateState !== "idle") return;
    const id = setTimeout(runScenario, 600);
    return () => clearTimeout(id);
  }, [inView, gateState, runScenario, reduced]);

  const currentColor =
    gateState === "allowed" ? "var(--ok)" :
    gateState === "denied" ? "#f97316" :
    "var(--ink-2)";

  return (
    <section
      aria-labelledby="broker-heading"
      className="mx-auto max-w-wide px-5 sm:px-8"
      style={{ paddingTop: "clamp(64px, 9vw, 112px)", paddingBottom: "clamp(48px, 7vw, 96px)" }}
    >
      <Reveal>
        <p className="label mb-3" id="broker-heading">Tool Broker</p>
        <p className="h-display mb-4" style={{ fontSize: "clamp(22px, 3.5vw, 36px)", maxWidth: "44ch" }}>
          Agents never call tools directly.
        </p>
        <p className="text-ink-2 mb-14" style={{ fontSize: 15, maxWidth: "50ch" }}>
          Every tool call routes through the Broker — which checks contract
          permissions, deducts from the budget, and either grants or blocks
          the request before any side-effect occurs.
        </p>
      </Reveal>

      {/* SVG visualization */}
      <div
        className="rounded-[var(--radius)] border border-line overflow-hidden"
        style={{ background: "var(--bg)", boxShadow: "0 1px 3px rgba(0,0,0,0.04), 0 8px 24px -4px rgba(0,0,0,0.06)" }}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-line flex items-center gap-3" style={{ background: "var(--bg-subtle)" }}>
          <span className="label">Broker gate · live replay</span>
          <span
            className="ml-auto label"
            style={{ color: currentColor, transition: "color 0.3s ease" }}
          >
            {gateState === "idle" && "WAITING"}
            {gateState === "traveling" && "ROUTING"}
            {gateState === "allowed" && "ALLOWED"}
            {gateState === "denied" && "BLOCKED"}
          </span>
        </div>

        <div
          role="img"
          aria-label={`Tool Broker gate — ${scenario.agent} requests ${scenario.tool}: ${gateState}`}
        >
          <svg
            ref={svgRef}
            viewBox="0 0 500 220"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            style={{ width: "100%", height: "auto" }}
          >
            {/* Path */}
            <path
              d={PATH_D}
              fill="none"
              stroke="var(--border)"
              strokeWidth={1}
              strokeDasharray="4 4"
            />

            {/* Animated path overlay when traveling */}
            {gateState === "traveling" && !reduced && (
              <motion.path
                d={PATH_D}
                fill="none"
                stroke={scenario.outcome === "allow" ? "var(--accent)" : "#f97316"}
                strokeWidth={1.5}
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0.5 }}
                animate={{ pathLength: 1, opacity: 0.8 }}
                transition={{ duration: 1.4, ease: [0.22, 0.7, 0.25, 1] as [number, number, number, number] }}
              />
            )}

            {/* Agent node */}
            <g transform={`translate(${AGENT_X}, ${AGENT_Y})`}>
              <circle r={22} fill="var(--bg)" stroke="var(--border)" strokeWidth={1.5} />
              <text
                textAnchor="middle"
                fontSize={8}
                fontFamily="var(--font-mono)"
                letterSpacing="0.05em"
                fill="var(--ink-2)"
                dy="-4"
                style={{ userSelect: "none" }}
                aria-hidden="true"
              >
                {scenario.agent.toUpperCase()}
              </text>
              <text
                textAnchor="middle"
                fontSize={7}
                fontFamily="var(--font-mono)"
                fill="var(--ink-3)"
                dy="7"
                style={{ userSelect: "none" }}
                aria-hidden="true"
              >
                AGENT
              </text>
            </g>

            {/* Token */}
            {!reduced && (
              <Token
                progress={tokenProgress}
                outcome={scenario.outcome}
                reduced={reduced}
              />
            )}

            {/* Broker gate */}
            <GateIndicator state={gateState} reduced={reduced} />
          </svg>
        </div>

        {/* Tool request log */}
        <div className="px-5 py-4 border-t border-line">
          <div
            className="font-mono flex flex-wrap items-center gap-x-3 gap-y-1"
            style={{ fontSize: 11 }}
          >
            <span className="text-ink-3">REQUEST</span>
            <span
              className="text-ink border border-line rounded px-2 py-0.5"
              style={{ background: "var(--bg-subtle)" }}
            >
              {scenario.agent}
            </span>
            <span className="text-ink-3">→</span>
            <span className="text-ink">{scenario.tool}</span>
            <span
              className="ml-auto"
              style={{ color: currentColor, transition: "color 0.3s ease" }}
            >
              {gateState === "idle" && "—"}
              {gateState === "traveling" && "checking..."}
              {gateState === "allowed" && `✓ ${scenario.reason}`}
              {gateState === "denied" && `✕ ${scenario.reason}`}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
