"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

export interface RawToggleProps {
  label?: string;
  content: string;
}

const EASE = [0.16, 1, 0.3, 1] as const;
const DURATION = 0.27;

export function RawToggle({ label = "Show raw", content }: RawToggleProps) {
  const [open, setOpen] = useState(false);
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

  const transition = shouldReduceMotion
    ? { duration: 0.001 }
    : { duration: DURATION, ease: EASE };

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-3 hover:text-ink-2 transition-colors"
      >
        <motion.svg
          aria-hidden="true"
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          animate={{ rotate: open ? 90 : 0 }}
          transition={transition}
          style={{ color: open ? "var(--accent)" : "currentColor" }}
        >
          <path
            d="M4 2.5L7.5 6L4 9.5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </motion.svg>
        {open ? "Hide raw" : label}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="raw-content"
            initial="initial"
            animate="animate"
            exit="exit"
            variants={panelVariants}
            transition={transition}
            style={{ overflow: "hidden" }}
          >
            <div className="mt-2">
              <pre
                className="bg-sunken rounded text-[12px] font-mono text-ink-2 p-3 overflow-auto max-h-64 whitespace-pre-wrap break-all"
                tabIndex={0}
                aria-label="Raw content"
              >
                {content}
              </pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
