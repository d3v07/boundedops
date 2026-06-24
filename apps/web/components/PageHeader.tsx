import type { ReactNode } from "react";
import Link from "next/link";

export interface PageHeaderProps {
  back?: { href: string; label: string };
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function PageHeader({ back, eyebrow, title, subtitle, action }: PageHeaderProps) {
  return (
    <div className="mb-10">
      {back && (
        <Link
          href={back.href}
          className="inline-flex items-center gap-1.5 text-[13px] text-ink-3 hover:text-ink-2 mb-4 transition-colors"
          aria-label={`Back to ${back.label}`}
        >
          <svg
            aria-hidden="true"
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
          >
            <path
              d="M9 11L5 7L9 3"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {back.label}
        </Link>
      )}

      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          {eyebrow && (
            <p className="label mb-2" aria-label={eyebrow}>
              {eyebrow}
            </p>
          )}
          <h1 className="h-display text-[28px] sm:text-[32px] text-ink">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-2 text-[15px] text-ink-2 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {action && (
          <div className="shrink-0 mt-1">
            {action}
          </div>
        )}
      </div>
    </div>
  );
}
