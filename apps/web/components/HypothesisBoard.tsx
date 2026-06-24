"use client";

import { useReducedMotion, motion } from "framer-motion";
import { Confidence } from "@/components";

/* ── Types ─────────────────────────────────────────────────────────────── */

export interface HypothesisBoardProps {
  hypotheses: { agent: string; hypothesis: string; confidence: number }[];
  disagreement: {
    detected: boolean;
    reason: string;
    max_confidence_gap: number;
  } | null;
  verdict: {
    root_cause: string;
    rejected_hypotheses: string[];
    confidence: number;
  } | null;
  className?: string;
}

/* ── Matching logic ────────────────────────────────────────────────────── */
// A hypothesis "matches" a string if it shares ≥1 keyword of ≥4 chars,
// or one is a substring of the other (all lowercased, punctuation stripped).
// This is intentionally lenient: NLP phrasing varies between agents.

function keywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4);
}

function looseMatch(a: string, b: string): boolean {
  const aLow = a.toLowerCase();
  const bLow = b.toLowerCase();
  if (aLow.includes(bLow) || bLow.includes(aLow)) return true;
  const aKw = new Set(keywords(a));
  for (const w of keywords(b)) {
    if (aKw.has(w)) return true;
  }
  return false;
}

type Fate = "accepted" | "rejected" | "neutral";

function computeFate(
  hyp: string,
  verdict: HypothesisBoardProps["verdict"]
): Fate {
  if (!verdict) return "neutral";
  if (looseMatch(hyp, verdict.root_cause)) return "accepted";
  for (const r of verdict.rejected_hypotheses) {
    if (looseMatch(hyp, r)) return "rejected";
  }
  return "neutral";
}

/* ── Sub-components ────────────────────────────────────────────────────── */

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M2.5 7.5L5.5 10.5L11.5 3.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CrossIcon({ className }: { className?: string }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M2 2L10 10M10 2L2 10"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ArrowRight() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="shrink-0 text-ink-4"
    >
      <path
        d="M3 8h10M9 4l4 4-4 4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* Hypothesis card with fate styling */
interface HypCardProps {
  agent: string;
  hypothesis: string;
  confidence: number;
  fate: Fate;
  index: number;
  reducedMotion: boolean;
}

function HypCard({
  agent,
  hypothesis,
  confidence,
  fate,
  index,
  reducedMotion,
}: HypCardProps) {
  const fadeIn = {
    initial: { opacity: reducedMotion ? 1 : 0, y: reducedMotion ? 0 : 6 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: reducedMotion ? 0 : 0.3,
      delay: index * 0.08,
      ease: [0.22, 0.7, 0.25, 1] as const,
    },
  };

  const borderCls =
    fate === "accepted"
      ? "border-accent/30 bg-accent-soft/40"
      : fate === "rejected"
      ? "border-line bg-subtle/60"
      : "border-line bg-bg";

  const agentCls =
    fate === "accepted"
      ? "text-accent"
      : fate === "rejected"
      ? "text-ink-4"
      : "text-ink-3";

  const textCls =
    fate === "accepted"
      ? "text-ink"
      : fate === "rejected"
      ? "text-ink-3 line-through decoration-ink-4"
      : "text-ink-2";

  return (
    <motion.article
      {...fadeIn}
      aria-label={`${agent} hypothesis — ${fate}`}
      className={`relative rounded border px-4 py-3.5 space-y-2.5 ${borderCls}`}
    >
      {/* Fate badge (top-right) */}
      {fate !== "neutral" && (
        <span
          aria-hidden="true"
          className={`absolute top-3 right-3 flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide
            ${fate === "accepted"
              ? "bg-ok-soft text-ok"
              : "bg-bad-soft text-bad"
            }`}
        >
          {fate === "accepted" ? (
            <CheckIcon className="shrink-0" />
          ) : (
            <CrossIcon className="shrink-0" />
          )}
          {fate}
        </span>
      )}

      {/* Agent label */}
      <p className={`label ${agentCls} pr-16`}>{agent}</p>

      {/* Hypothesis text */}
      <p className={`text-[14px] leading-snug ${textCls}`}>{hypothesis}</p>

      {/* Confidence bar — dim if rejected */}
      <div className={fate === "rejected" ? "opacity-40" : undefined}>
        <Confidence value={confidence} />
      </div>
    </motion.article>
  );
}

/* Conflict / consensus strip */
function ConflictStrip({
  disagreement,
}: {
  disagreement: HypothesisBoardProps["disagreement"];
}) {
  const detected = disagreement?.detected ?? false;
  const gapPct = Math.round((disagreement?.max_confidence_gap ?? 0) * 100);

  return (
    <div className="flex flex-col items-center gap-3 shrink-0 w-full md:w-auto">
      {/* connector line (desktop only) */}
      <div
        aria-hidden="true"
        className="hidden md:block flex-1 w-px bg-line min-h-[24px]"
      />

      <div
        role="status"
        aria-label={
          detected
            ? `Disagreement detected: ${disagreement?.reason}`
            : "Consensus — no material disagreement"
        }
        className={`w-full md:w-[200px] rounded px-3.5 py-3 space-y-1.5 text-center
          ${detected ? "bg-warn-soft" : "bg-ok-soft"}`}
      >
        <p
          className={`label ${detected ? "text-warn" : "text-ok"}`}
        >
          {detected ? "Disagreement" : "Consensus"}
        </p>
        <p
          className={`text-[12px] leading-snug ${detected ? "text-warn" : "text-ok"}`}
        >
          {detected
            ? disagreement!.reason
            : "No material disagreement between agents."}
        </p>
        {detected && gapPct > 0 && (
          <p className="tnum text-[11px] text-warn/80 font-mono">
            {gapPct}% confidence gap
          </p>
        )}
      </div>

      {/* arrow toward verdict (desktop) */}
      <div aria-hidden="true" className="hidden md:flex items-center gap-0.5">
        <div className="w-px flex-1 bg-line min-h-[24px]" />
        <ArrowRight />
      </div>

      {/* arrow toward verdict (mobile) */}
      <div
        aria-hidden="true"
        className="flex md:hidden items-center justify-center w-full py-1"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          className="text-ink-4 rotate-90"
        >
          <path
            d="M3 8h10M9 4l4 4-4 4"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

/* Judge&rsquo;s ruling card */
function VerdictCard({
  verdict,
  totalHypotheses,
  acceptedCount,
  rejectedCount,
  reducedMotion,
}: {
  verdict: NonNullable<HypothesisBoardProps["verdict"]>;
  totalHypotheses: number;
  acceptedCount: number;
  rejectedCount: number;
  reducedMotion: boolean;
}) {

  return (
    <motion.div
      initial={reducedMotion ? {} : { opacity: 0, y: 8 }}
      animate={reducedMotion ? {} : { opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.25, ease: [0.22, 0.7, 0.25, 1] }}
      className="rounded border border-accent/25 bg-accent-soft/30 px-5 py-5 space-y-4 h-fit"
    >
      <p className="label text-accent">Judge&rsquo;s Ruling</p>

      <p className="font-display text-[20px] leading-snug text-ink tracking-tight">
        {verdict.root_cause}
      </p>

      <Confidence value={verdict.confidence} />

      <hr className="border-line" />

      {/* Stats row */}
      <div className="flex items-center gap-4 flex-wrap">
        <div className="space-y-0.5">
          <p className="tnum text-[18px] font-medium text-ink">
            {totalHypotheses}
          </p>
          <p className="label text-ink-3">
            {totalHypotheses === 1 ? "hypothesis" : "hypotheses"}
          </p>
        </div>
        <div className="space-y-0.5">
          <p className="tnum text-[18px] font-medium text-bad">{rejectedCount}</p>
          <p className="label text-ink-3">
            {rejectedCount === 1 ? "rejected" : "rejected"}
          </p>
        </div>
        <div className="space-y-0.5">
          <p className="tnum text-[18px] font-medium text-ok">{acceptedCount}</p>
          <p className="label text-ink-3">accepted</p>
        </div>
      </div>

      {/* Rejected list */}
      {verdict.rejected_hypotheses.length > 0 && (
        <div className="space-y-1.5">
          <p className="label text-ink-3">Rejected</p>
          <ul className="space-y-1" aria-label="Rejected hypotheses">
            {verdict.rejected_hypotheses.map((r) => (
              <li
                key={r}
                className="flex items-start gap-1.5 text-[12px] text-ink-3 line-through decoration-ink-4"
              >
                <CrossIcon className="shrink-0 mt-0.5 text-bad/50" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </motion.div>
  );
}

/* ── Main component ────────────────────────────────────────────────────── */

export function HypothesisBoard({
  hypotheses,
  disagreement,
  verdict,
  className = "",
}: HypothesisBoardProps) {
  const reducedMotion = useReducedMotion() ?? false;

  /* Sort: accepted first, neutral middle, rejected last */
  const sortedHyps = [...hypotheses].sort((a, b) => {
    const order: Record<Fate, number> = { accepted: 0, neutral: 1, rejected: 2 };
    return order[computeFate(a.hypothesis, verdict)] - order[computeFate(b.hypothesis, verdict)];
  });
  const acceptedCount = hypotheses.filter(
    (h) => computeFate(h.hypothesis, verdict) === "accepted",
  ).length;
  const rejectedFateCount = hypotheses.filter(
    (h) => computeFate(h.hypothesis, verdict) === "rejected",
  ).length;

  if (hypotheses.length === 0) {
    return (
      <section
        aria-label="Analysis of Competing Hypotheses"
        className={`flex flex-col items-center justify-center py-12 px-6 text-center ${className}`}
      >
        <div
          aria-hidden="true"
          className="mb-4 flex h-9 w-9 items-center justify-center rounded bg-subtle"
        >
          <span className="font-mono text-[16px] text-ink-4">∅</span>
        </div>
        <p className="text-[15px] font-medium text-ink">No hypotheses yet</p>
        <p className="mt-1.5 text-[13px] text-ink-3 max-w-xs leading-relaxed">
          Investigator agents have not submitted competing root-cause claims for
          this run.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Analysis of Competing Hypotheses board"
      className={`w-full ${className}`}
    >
      {/* Eyebrow */}
      <p className="label text-ink-3 mb-4">
        Analysis of competing hypotheses
      </p>

      {/* Three-column layout — stacks on mobile */}
      <div className="flex flex-col md:flex-row gap-5 md:gap-0 items-stretch">
        {/* LEFT — Competing hypotheses */}
        <div className="flex-1 min-w-0 space-y-2.5" role="list" aria-label="Competing hypotheses">
          <p className="label text-ink-3 mb-3">
            Competing hypotheses
            <span className="tnum ml-2 text-ink-4">{hypotheses.length}</span>
          </p>
          {sortedHyps.map(({ agent, hypothesis, confidence }, i) => {
            const fate = computeFate(hypothesis, verdict);
            return (
              <HypCard
                key={`${agent}-${i}`}
                agent={agent}
                hypothesis={hypothesis}
                confidence={confidence}
                fate={fate}
                index={i}
                reducedMotion={reducedMotion}
              />
            );
          })}
        </div>

        {/* MIDDLE — Conflict strip */}
        <div className="md:mx-5 flex md:flex-col items-center justify-center">
          <ConflictStrip disagreement={disagreement} />
        </div>

        {/* RIGHT — Verdict */}
        <div className="flex-1 min-w-0">
          <p className="label text-ink-3 mb-3">Judge&rsquo;s ruling</p>
          {verdict ? (
            <VerdictCard
              verdict={verdict}
              totalHypotheses={hypotheses.length}
              acceptedCount={acceptedCount}
              rejectedCount={rejectedFateCount}
              reducedMotion={reducedMotion}
            />
          ) : (
            <div className="rounded border border-line bg-subtle px-4 py-6 text-center space-y-1">
              <p className="text-[13px] text-ink-3">Pending verdict</p>
              <p className="text-[12px] text-ink-4">
                The judge agent has not ruled yet.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
