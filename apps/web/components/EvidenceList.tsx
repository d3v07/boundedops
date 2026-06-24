import { Collapsible, Confidence, RawToggle } from "@/components";
import { Stagger, StaggerItem } from "@/components/Motion";

interface EvidenceItem {
  agent_name: string;
  evidence_type: string;
  source_tool: string;
  claim: string;
  supports: string[];
  confidence: number;
  payload: Record<string, unknown>;
}

interface EvidenceListProps {
  evidence: EvidenceItem[];
  className?: string;
}

const TYPE_ORDER = ["log", "metric", "change", "query", "runbook"] as const;

const TYPE_LABELS: Record<string, string> = {
  log: "Logs",
  metric: "Metrics",
  change: "Changes",
  query: "Queries",
  runbook: "Runbooks",
};

function groupEvidence(evidence: EvidenceItem[]): Map<string, EvidenceItem[]> {
  const ordered = new Map<string, EvidenceItem[]>();

  for (const type of TYPE_ORDER) {
    const items = evidence.filter((e) => e.evidence_type === type);
    if (items.length > 0) ordered.set(type, items);
  }

  for (const item of evidence) {
    if (!TYPE_ORDER.includes(item.evidence_type as (typeof TYPE_ORDER)[number])) {
      const existing = ordered.get(item.evidence_type) ?? [];
      if (existing.length === 0) ordered.set(item.evidence_type, []);
      ordered.get(item.evidence_type)!.push(item);
    }
  }

  return ordered;
}

function EvidenceItemRow({ item }: { item: EvidenceItem }) {
  const summary = (
    <div className="flex-1 min-w-0 space-y-1">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[13px] text-ink-2 leading-none">{item.agent_name}</span>
        <span className="text-ink-3 text-[11px] leading-none select-none">·</span>
        <span className="font-mono text-[11px] text-ink-3 leading-none">{item.source_tool}</span>
      </div>
      <p className="text-[14px] text-ink leading-snug">{item.claim}</p>
      <Confidence value={item.confidence} className="max-w-[200px]" />
    </div>
  );

  return (
    <Collapsible summary={summary} defaultOpen={false}>
      <div className="pl-5 space-y-3 pt-1 pb-2">
        {item.supports.length > 0 && (
          <ul className="space-y-1">
            {item.supports.map((s, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-[5px] shrink-0 w-1 h-1 rounded-full bg-ink-3" aria-hidden="true" />
                <span className="text-[13px] text-ink-2 leading-snug">{s}</span>
              </li>
            ))}
          </ul>
        )}
        <RawToggle label="Show payload" content={JSON.stringify(item.payload, null, 2)} />
      </div>
    </Collapsible>
  );
}

export function EvidenceList({ evidence = [], className = "" }: EvidenceListProps) {
  if (evidence.length === 0) {
    return (
      <div className={`flex items-center justify-center py-12 ${className}`}>
        <p className="text-[14px] text-ink-3">No evidence collected yet.</p>
      </div>
    );
  }

  const groups = groupEvidence(evidence);

  return (
    <Stagger className={`space-y-6 ${className}`} gap={0.08}>
      {Array.from(groups.entries()).map(([type, items]) => {
        const label = TYPE_LABELS[type] ?? type.charAt(0).toUpperCase() + type.slice(1);
        return (
          <StaggerItem key={type}>
            <p className="label text-ink-3 mb-2">{label}</p>
            <Stagger className="rounded-lg border border-line bg-bg" gap={0.04}>
              {items.map((item, i) => (
                <StaggerItem key={i} className="px-4 border-b border-line last:border-0">
                  <EvidenceItemRow item={item} />
                </StaggerItem>
              ))}
            </Stagger>
          </StaggerItem>
        );
      })}
    </Stagger>
  );
}
