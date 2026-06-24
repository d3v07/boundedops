"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";

export interface TabsProps {
  tabs: { href: string; label: string }[];
  className?: string;
}

export function Tabs({ tabs, className = "" }: TabsProps) {
  const pathname = usePathname();
  const reducedMotion = useReducedMotion();

  const isActive = (href: string) => pathname === href;

  return (
    <nav
      aria-label="Tab navigation"
      className={`flex items-end gap-0 border-b border-line overflow-x-auto ${className}`}
    >
      {tabs.map((tab) => {
        const active = isActive(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={[
              "relative px-4 py-2.5 text-[14px] transition-colors whitespace-nowrap",
              active
                ? "text-ink font-medium"
                : "text-ink-3 hover:text-ink-2",
            ].join(" ")}
          >
            {tab.label}
            {active && (
              <motion.span
                aria-hidden="true"
                layoutId={reducedMotion ? undefined : "tab-underline"}
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent rounded-t"
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
