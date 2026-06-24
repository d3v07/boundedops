"use client";

import { useRef } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";

export interface ConfidenceProps {
  value: number; // 0..1
  className?: string;
}

export function Confidence({ value, className = "" }: ConfidenceProps) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  const reduced = useReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const inView = useInView(trackRef, { once: true, margin: "0px 0px -20px 0px" });

  return (
    <div
      className={`flex items-center gap-3 ${className}`}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Confidence: ${pct}%`}
    >
      <div ref={trackRef} className="flex-1 h-[3px] bg-sunken rounded-full overflow-hidden">
        <motion.div
          className="h-full bg-[#0f766e] rounded-full origin-left"
          initial={{ scaleX: reduced ? 1 : 0 }}
          animate={{ scaleX: reduced || inView ? 1 : 0 }}
          transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1], delay: 0.05 }}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="tnum text-[12px] text-ink-3 shrink-0 tabular-nums">
        {pct}%
      </span>
    </div>
  );
}
