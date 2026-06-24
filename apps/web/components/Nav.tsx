"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoLockup } from "@/components/Logo";

const NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/evals", label: "Evals" },
];

export function Nav() {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/dashboard"
      ? pathname.startsWith("/dashboard") ||
        pathname.startsWith("/incidents") ||
        pathname.startsWith("/runs")
      : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-bg/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-wide items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="flex items-center" aria-label="BoundedOps — home">
          <LogoLockup height={36} />
        </Link>

        <nav className="ml-auto flex items-center gap-0.5" aria-label="Primary">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={isActive(n.href) ? "page" : undefined}
              className={`rounded-sm px-3 py-1.5 text-[14px] transition-colors ${
                isActive(n.href) ? "text-ink" : "text-ink-3 hover:text-ink-2"
              }`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
