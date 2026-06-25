/* BoundedOps — Calm Governance component kit */

/* ── Core layout & navigation ───────────────────────────────────────────── */
export { Nav } from "./Nav";

export { PageHeader } from "./PageHeader";
export type { PageHeaderProps } from "./PageHeader";

export { Section } from "./Section";
export type { SectionProps } from "./Section";

export { Card } from "./Card";
export type { CardProps } from "./Card";

export { Tabs } from "./Tabs";
export type { TabsProps } from "./Tabs";

/* ── Status & data display ──────────────────────────────────────────────── */
export { StatusBadge } from "./StatusBadge";
export type { StatusBadgeProps, StatusBadgeVariant } from "./StatusBadge";

export { Metric, MetricRow } from "./Metric";
export type { MetricProps, MetricRowProps } from "./Metric";

export { Confidence } from "./Confidence";
export type { ConfidenceProps } from "./Confidence";

export { DataList } from "./DataList";
export type { DataListProps } from "./DataList";

/* ── Interactive primitives ─────────────────────────────────────────────── */
export { Collapsible } from "./Collapsible";
export type { CollapsibleProps } from "./Collapsible";

export { RawToggle } from "./RawToggle";
export type { RawToggleProps } from "./RawToggle";

/* ── State components ───────────────────────────────────────────────────── */
export { EmptyState, LoadingState, ErrorState } from "./StateComponents";
export type { EmptyStateProps, LoadingStateProps, ErrorStateProps } from "./StateComponents";

/* ── Domain components ──────────────────────────────────────────────────── */
export { HypothesisBoard } from "./HypothesisBoard";
export { ApprovalGate } from "./ApprovalGate";
export { RolloutPanel } from "./RolloutPanel";
export * from "./Timeline";
export * from "./ContractSummary";
export * from "./NegotiationTranscript";
export * from "./EvidenceList";
export * from "./VerdictSummary";
export * from "./BrokerLog";
