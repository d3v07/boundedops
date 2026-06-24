import type { ReactNode } from "react";

export interface SectionProps {
  label?: string;
  title?: string;
  children: ReactNode;
  className?: string;
}

export function Section({ label, title, children, className = "" }: SectionProps) {
  return (
    <section className={`space-y-4 ${className}`}>
      {(label || title) && (
        <div className="space-y-1">
          {label && (
            <p className="label" aria-label={label}>
              {label}
            </p>
          )}
          {title && (
            <h2 className="text-[18px] font-medium text-ink leading-snug">
              {title}
            </h2>
          )}
        </div>
      )}
      {children}
    </section>
  );
}
