"use client";

/**
 * ScrollSeal — a thin teal SVG ring that fills its pathLength as you scroll
 * into the final CTA section. "Contract signed" payoff animation.
 * Reduced-motion: full ring shown immediately.
 */

import { useRef } from "react";
import { motion, useScroll, useTransform, useReducedMotion } from "framer-motion";

interface ScrollSealProps {
  size?: number;
  className?: string;
}

export function ScrollSeal({ size = 64, className }: ScrollSealProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end center"],
  });

  const pathLength = useTransform(scrollYProgress, [0, 1], [0, 1]);
  const opacity = useTransform(scrollYProgress, [0, 0.1], [0, 1]);

  const r = (size / 2) - 3;
  const cx = size / 2;
  const cy = size / 2;

  if (reduced) {
    return (
      <div
        ref={ref}
        aria-hidden="true"
        className={className}
        style={{ width: size, height: size }}
      >
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.5}
            strokeLinecap="round"
          />
          {/* Checkmark */}
          <path
            d={`M${cx - r * 0.35} ${cy} l${r * 0.3} ${r * 0.3} l${r * 0.5} -${r * 0.5}`}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={className}
      style={{ width: size, height: size }}
    >
      <motion.svg
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        style={{ opacity }}
      >
        {/* Track ring */}
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth={1.5}
        />
        {/* Filling ring — rotated -90° so it starts at 12 o'clock */}
        <motion.circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={1.5}
          strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cy})`}
          style={{ pathLength }}
        />
        {/* Dot at the fill tip */}
        <motion.circle
          cx={cx}
          cy={cy - r}
          r={2.5}
          fill="var(--accent)"
          style={{ opacity: pathLength }}
        />
      </motion.svg>
    </div>
  );
}
