"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

export interface CollapsibleProps {
  summary: ReactNode;
  count?: number;
  defaultOpen?: boolean;
  children: ReactNode;
}

const EASE = [0.16, 1, 0.3, 1] as const;
const DURATION = 0.27;

export function Collapsible({ summary, count, defaultOpen = false, children }: CollapsibleProps) {
  const [open, setOpen] = useState(defaultOpen);
  const shouldReduceMotion = useReducedMotion();

  const panelVariants = shouldReduceMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit:    { opacity: 0 },
      }
    : {
        initial: { height: 0, opacity: 0 },
        animate: { height: "auto", opacity: 1 },
        exit:    { height: 0, opacity: 0 },
      };

  const panelTransition = shouldReduceMotion
    ? { duration: 0.001 }
    : { duration: DURATION, ease: EASE };

  const chevronTransition = shouldReduceMotion
    ? { duration: 0.001 }
    : { duration: DURATION, ease: EASE };

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 py-2.5 text-left group"
      >
        <motion.svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 14 14"
          fill="none"
          animate={{ rotate: open ? 90 : 0 }}
          transition={chevronTransition}
          className="shrink-0"
          style={{ color: open ? "var(--accent)" : "var(--ink-3)" }}
        >
          <path
            d="M5 3L9 7L5 11"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </motion.svg>

        <span className="flex-1 min-w-0 text-[14px] text-ink group-hover:text-ink transition-colors">
          {summary}
        </span>

        {count !== undefined && (
          <span
            className="shrink-0 rounded-sm bg-subtle font-mono text-[11px] text-ink-3 px-1.5 py-0.5 tabular-nums"
            aria-label={`${count} items`}
          >
            {count}
          </span>
        )}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="content"
            initial="initial"
            animate="animate"
            exit="exit"
            variants={panelVariants}
            transition={panelTransition}
            style={{ overflow: "hidden" }}
          >
            <div className="pb-2">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
