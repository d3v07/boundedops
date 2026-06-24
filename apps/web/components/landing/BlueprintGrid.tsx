"use client";

/**
 * BlueprintGrid — faint CSS linear-gradient grid lines with mono corner labels.
 * Used behind the hero section at ~5% opacity.
 * Pure static decoration: aria-hidden, pointer-events-none.
 */

import { useRef, useEffect, useCallback } from "react";
import { useReducedMotion } from "framer-motion";

interface BlueprintGridProps {
  /** Whether to track cursor for a subtle spotlight. */
  spotlight?: boolean;
  className?: string;
}

export function BlueprintGrid({ spotlight = true, className }: BlueprintGridProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = useCallback((e: MouseEvent) => {
    if (!ref.current || reduced) return;
    const rect = ref.current.getBoundingClientRect();
    ref.current.style.setProperty("--sx", `${e.clientX - rect.left}px`);
    ref.current.style.setProperty("--sy", `${e.clientY - rect.top}px`);
  }, [reduced]);

  useEffect(() => {
    if (!spotlight || reduced) return;
    window.addEventListener("mousemove", handleMove, { passive: true });
    return () => window.removeEventListener("mousemove", handleMove);
  }, [spotlight, reduced, handleMove]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`absolute inset-0 pointer-events-none overflow-hidden${className ? ` ${className}` : ""}`}
    >
      {/* Grid lines */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `
            linear-gradient(to right, var(--border) 1px, transparent 1px),
            linear-gradient(to bottom, var(--border) 1px, transparent 1px)
          `,
          backgroundSize: "56px 56px",
          opacity: 0.5,
        }}
      />

      {/* Cursor spotlight over the grid */}
      {spotlight && !reduced && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "radial-gradient(380px circle at var(--sx, 50%) var(--sy, 50%), rgba(15,118,110,0.06) 0%, transparent 70%)",
          }}
        />
      )}
    </div>
  );
}
