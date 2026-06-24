"use client";

/**
 * Section 4 — ARCL Handshake (mechanism)
 * Signature animation: pinned scrollytelling — sticky contract panel whose fields
 * fill step-by-step as you scroll. useScroll → useTransform → step index.
 * Reduced-motion: all fields visible, no sticky pin.
 */

import { useRef, useState, useEffect } from "react";
import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
  type MotionValue,
} from "framer-motion";
import { Reveal } from "@/components/Motion";

/* ── Data ─────────────────────────────────────────────────────────────────── */

interface ContractField {
  key: string;
  label: string;
  value: string;
  color?: string;
}

const CONTRACT_FIELDS: ContractField[] = [
  {
    key: "budget",
    label: "budget_tokens",
    value: "4000",
    color: "var(--ink)",
  },
  {
    key: "allowed",
    label: "allowed_tools",
    value: '["read_logs","query_db_replica","read_k8s_status"]',
    color: "var(--ok)",
  },
  {
    key: "blocked",
    label: "blocked_tools",
    value: '["execute_rollback","scale_deployment","delete_resource"]',
    color: "var(--bad)",
  },
  {
    key: "approval",
    label: "approval_required",
    value: '"human"',
    color: "var(--warn)",
  },
];

const STEPS = [
  {
    title: "Agents convene",
    desc: "Before any tool may be called, all agents negotiate the contract. No authority is assumed.",
  },
  {
    title: "Budget locked",
    desc: "Token budget is set. Each tool call is charged against it. Agents are blocked once the budget is exhausted.",
  },
  {
    title: "Tool rights declared",
    desc: "Allowed tools are whitelisted. Anything outside the list is rejected by the Broker immediately.",
  },
  {
    title: "High-risk ops blocked",
    desc: "Write operations — rollbacks, scaling, deletions — are blocked at the contract level, always.",
  },
  {
    title: "Human gate required",
    desc: "Production side-effects require explicit human approval. The run blocks until confirmed.",
  },
];

/* ── Hook: subscribe to a MotionValue as React state ─────────────────────── */

function useMotionValueState<T>(mv: MotionValue<T>): T {
  const [value, setValue] = useState<T>(mv.get());
  useEffect(() => {
    const unsub = mv.on("change", setValue);
    return unsub;
  }, [mv]);
  return value;
}

/* ── Contract panel ───────────────────────────────────────────────────────── */

function ContractPanel({ stepIdx, reduced }: { stepIdx: number; reduced: boolean }) {
  const visible = Math.min(stepIdx, CONTRACT_FIELDS.length);

  return (
    <div
      className="rounded-[var(--radius)] border border-line overflow-hidden"
      style={{
        background: "var(--bg)",
        boxShadow: "0 1px 3px rgba(0,0,0,0.04), 0 8px 32px -4px rgba(0,0,0,0.06)",
      }}
      role="region"
      aria-label="ARCL contract fields"
    >
      {/* Chrome */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-line" style={{ background: "var(--bg-subtle)" }}>
        {[0, 1, 2].map((i) => (
          <span key={i} className="w-2.5 h-2.5 rounded-full border border-line" style={{ background: "var(--bg-sunken)" }} aria-hidden="true" />
        ))}
        <span className="ml-3 label">contract.arcl</span>
      </div>

      {/* Body */}
      <div className="p-5 font-mono leading-relaxed space-y-3" style={{ fontSize: 12, minHeight: 220 }}>
        <div className="text-ink-3">{"{"}</div>

        {CONTRACT_FIELDS.map((field, i) => (
          <motion.div
            key={field.key}
            className="pl-5"
            animate={{
              opacity: i < visible ? 1 : 0,
              x: i < visible ? 0 : -8,
            }}
            transition={{
              duration: reduced ? 0 : 0.35,
              ease: [0.22, 0.7, 0.25, 1] as [number, number, number, number],
            }}
            aria-hidden={i >= visible ? true : undefined}
          >
            <span className="text-ink-3">&quot;{field.label}&quot;</span>
            <span className="text-ink-3">: </span>
            <span style={{ color: field.color }}>{field.value}</span>
            {i < CONTRACT_FIELDS.length - 1 && <span className="text-ink-4">,</span>}
          </motion.div>
        ))}

        {visible >= CONTRACT_FIELDS.length && (
          <motion.div
            className="text-ink-3"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduced ? 0 : 0.3, ease: [0.22, 0.7, 0.25, 1] as [number, number, number, number] }}
          >
            {"}"}
          </motion.div>
        )}
      </div>

      {/* Status footer */}
      <div className="flex items-center gap-2 px-4 py-3 border-t border-line">
        <span
          className="w-2 h-2 rounded-full"
          style={{
            background: visible >= CONTRACT_FIELDS.length ? "var(--ok)" : "var(--warn)",
            transition: "background 0.4s ease",
          }}
          aria-hidden="true"
        />
        <span
          className="label"
          style={{ color: visible >= CONTRACT_FIELDS.length ? "var(--ok)" : "var(--warn)" }}
        >
          {visible >= CONTRACT_FIELDS.length ? "SIGNED · ALL AGENTS" : `${visible}/${CONTRACT_FIELDS.length} FIELDS`}
        </span>
      </div>
    </div>
  );
}

/* ── Reduced-motion static layout ─────────────────────────────────────────── */

function StaticLayout() {
  return (
    <section
      aria-labelledby="arcl-heading"
      className="mx-auto max-w-wide px-5 sm:px-8"
      style={{ paddingTop: "clamp(64px, 9vw, 112px)", paddingBottom: "clamp(48px, 7vw, 96px)" }}
    >
      <Reveal>
        <p className="label mb-3" id="arcl-heading">ARCL contract</p>
        <p className="h-display mb-12" style={{ fontSize: "clamp(22px, 3.5vw, 36px)", maxWidth: "44ch" }}>
          Authority declared before any agent acts.
        </p>
      </Reveal>
      <ContractPanel stepIdx={CONTRACT_FIELDS.length} reduced={true} />
      <div className="mt-8 space-y-4">
        {STEPS.map((s) => (
          <div key={s.title} className="border-b border-line pb-4 last:border-0">
            <p className="font-display font-semibold text-ink mb-1" style={{ fontSize: 14 }}>{s.title}</p>
            <p className="text-ink-2 text-sm">{s.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── Step row — animated opacity by active step ──────────────────────────── */

function StepRow({ step, index, stepMv }: { step: typeof STEPS[number]; index: number; stepMv: MotionValue<number> }) {
  const currentStep = useMotionValueState(stepMv);
  const isActive = currentStep === index;
  const isPast = currentStep > index;

  return (
    <motion.div
      className="flex gap-4 py-4 border-b border-line last:border-0"
      animate={{ opacity: isActive ? 1 : isPast ? 0.4 : 0.25 }}
      transition={{ duration: 0.3, ease: [0.22, 0.7, 0.25, 1] as [number, number, number, number] }}
    >
      <div className="shrink-0 pt-0.5">
        <span
          className="label flex items-center justify-center w-6 h-6 rounded-full border"
          style={{
            borderColor: isActive ? "var(--accent)" : "var(--border)",
            color: isActive ? "var(--accent)" : "var(--ink-3)",
            fontSize: 9,
            transition: "border-color 0.3s ease, color 0.3s ease",
          }}
        >
          {index + 1}
        </span>
      </div>
      <div>
        <p
          className="font-display font-semibold mb-1"
          style={{ fontSize: 14, color: isActive ? "var(--ink)" : "var(--ink-2)", transition: "color 0.3s ease" }}
        >
          {step.title}
        </p>
        <p className="text-ink-2 leading-relaxed" style={{ fontSize: 13 }}>{step.desc}</p>
      </div>
    </motion.div>
  );
}

/* ── Scrollytelling contract panel ────────────────────────────────────────── */

function ScrollPanel({ stepMv }: { stepMv: MotionValue<number> }) {
  const stepIdx = useMotionValueState(stepMv);
  return <ContractPanel stepIdx={stepIdx} reduced={false} />;
}

/* ── Main export ──────────────────────────────────────────────────────────── */

export function ArclHandshake() {
  const reduced = useReducedMotion() ?? false;
  const containerRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  const stepIdxFloat = useTransform(scrollYProgress, [0, 1], [0, STEPS.length - 1]);
  const stepIdxMv = useTransform(stepIdxFloat, (v) => Math.round(v));

  if (reduced) return <StaticLayout />;

  return (
    <section aria-labelledby="arcl-heading" style={{ paddingTop: "clamp(64px, 9vw, 112px)" }}>
      <div className="mx-auto max-w-wide px-5 sm:px-8">
        <Reveal>
          <p className="label mb-3" id="arcl-heading">ARCL contract</p>
          <p className="h-display mb-4" style={{ fontSize: "clamp(22px, 3.5vw, 36px)", maxWidth: "44ch" }}>
            Authority declared before any agent acts.
          </p>
          <p className="text-ink-2 mb-16" style={{ fontSize: 15, maxWidth: "48ch" }}>
            Scroll to watch the contract form — field by field, agents commit to
            their authority before the first tool call is issued.
          </p>
        </Reveal>
      </div>

      {/* Tall scroll container */}
      <div ref={containerRef} style={{ height: `${STEPS.length * 90}vh` }}>
        <div className="sticky top-0 h-screen flex items-center overflow-hidden">
          <div className="mx-auto max-w-wide px-5 sm:px-8 w-full">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-center">
              {/* Contract panel */}
              <ScrollPanel stepMv={stepIdxMv} />

              {/* Step list */}
              <div>
                {STEPS.map((step, i) => (
                  <StepRow key={step.title} step={step} index={i} stepMv={stepIdxMv} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ paddingBottom: "clamp(48px, 7vw, 96px)" }} />
    </section>
  );
}
