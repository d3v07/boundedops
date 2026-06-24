"use client";

import { useReducedMotion } from "framer-motion";
import { useCallback, useRef, type ReactNode } from "react";

export interface CardProps {
  title?: string;
  eyebrow?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Card({ title, eyebrow, action, children, className = "" }: CardProps) {
  const hasHeader = title || eyebrow || action;
  const reducedMotion = useReducedMotion();
  const rafRef = useRef<number | null>(null);
  const rectRef = useRef<DOMRect | null>(null);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion) return;
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const el = e.currentTarget;
      if (!rectRef.current) {
        rectRef.current = el.getBoundingClientRect();
      }
      const rect = rectRef.current;
      el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      el.style.setProperty("--my", `${e.clientY - rect.top}px`);
    });
  }, [reducedMotion]);

  const handleMouseLeave = useCallback(() => {
    rectRef.current = null;
  }, []);

  const motionClasses = reducedMotion
    ? ""
    : "motion-spotlight card-lift relative overflow-hidden";

  return (
    <div
      className={`bg-bg border border-line rounded overflow-hidden ${motionClasses} ${className}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      {hasHeader && (
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-line">
          <div className="min-w-0 space-y-0.5">
            {eyebrow && (
              <p className="label">
                {eyebrow}
              </p>
            )}
            {title && (
              <p className="text-[14px] font-medium text-ink leading-snug">
                {title}
              </p>
            )}
          </div>
          {action && (
            <div className="shrink-0">
              {action}
            </div>
          )}
        </div>
      )}
      <div className="px-5 py-4">
        {children}
      </div>
    </div>
  );
}
