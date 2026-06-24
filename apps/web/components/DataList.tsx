"use client";

import type { ReactNode } from "react";
import { useState } from "react";

export interface DataListProps {
  items: { label: string; value: ReactNode }[];
  max?: number;
}

export function DataList({ items, max }: DataListProps) {
  const [expanded, setExpanded] = useState(false);

  const visible =
    max !== undefined && !expanded ? items.slice(0, max) : items;
  const hidden  =
    max !== undefined ? items.length - max : 0;
  const showToggle = max !== undefined && items.length > max;

  return (
    <dl className="space-y-0">
      {visible.map((item, i) => (
        <div
          key={`${item.label}-${i}`}
          className="flex items-baseline justify-between gap-4 py-2 hover:bg-subtle -mx-1 px-1 rounded-sm transition-colors"
        >
          <dt className="text-[13px] text-ink-3 shrink-0">{item.label}</dt>
          <dd className="text-[13px] text-ink text-right min-w-0 break-words">
            {item.value}
          </dd>
        </div>
      ))}

      {showToggle && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-[12px] text-ink-3 hover:text-ink-2 transition-colors font-mono"
          >
            {expanded
              ? "Show less"
              : `Show ${hidden} more`}
          </button>
        </div>
      )}
    </dl>
  );
}
