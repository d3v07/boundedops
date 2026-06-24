import { LogoSpinner } from "@/components/Logo";

export default function Loading() {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center gap-3 bg-bg">
      <LogoSpinner size={56} label="Loading…" />
      <p className="font-mono text-[11px] text-ink-3">Loading…</p>
    </div>
  );
}
