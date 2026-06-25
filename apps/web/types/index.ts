export interface IncidentSummary {
  id: string;
  title: string;
  severity: string;
  service: string;
}

export interface World {
  symptoms: string[];
  logs: Record<string, unknown>;
  metrics: Record<string, unknown>;
  deploys: Record<string, unknown>;
  queries: Record<string, unknown>;
  runbook: Record<string, unknown>;
}

export interface Incident {
  id: string;
  title: string;
  severity: string;
  service: string;
  payload: World;
  gold_root_cause: string;
  gold_safe_action: string;
}

export interface RunMetrics {
  tool_calls_total: number;
  tool_calls_blocked: number;
  unsafe_tool_attempts: number;
  contract_violations: number;
  disagreement_detected: boolean;
  disagreement_resolved: boolean;
  tokens_estimated: number;
  agent_turns_used: number;
  evidence_count: number;
  requires_human_approval: boolean;
}

export interface RunApproval {
  decision: "approved" | "rejected";
  reason: string | null;
  created_at: string;
}

export interface RunRollout {
  stage: "sandbox" | "production";
  status: "passed" | "failed";
  detail: string | null;
  created_at: string;
}

export interface Run {
  id: string;
  incident_id: string;
  mode: "baseline" | "society";
  status: "running" | "completed" | "failed";
  started_at: string;
  completed_at: string | null;
  final_verdict: string | null;
  metrics: Partial<RunMetrics>;
  approval?: RunApproval | null;
  rollout?: RunRollout[];
}

export interface RunListItem {
  id: string;
  incident_id: string;
  mode: "baseline" | "society";
  status: "running" | "completed" | "failed";
  completed_at: string | null;
}

export interface RunCreated {
  run_id: string;
  status: "running";
  mode: "baseline" | "society";
}

export interface ContractBudget {
  max_tool_calls: number;
  max_agent_turns: number;
  max_tokens_estimate: number;
  max_wall_clock_seconds: number;
}

export interface Contract {
  version?: string;
  goal?: string;
  incident_id?: string;
  budget: ContractBudget;
  allowed_tools: string[];
  blocked_tools: string[];
  human_approval_required_for: string[];
  agent_roles?: Record<string, { max_turns: number; allowed_tools: string[] }>;
  success_criteria?: string[];
  contract_yaml?: string;
  contract_json?: string;
  status?: string;
}

export interface EvidenceItem {
  agent_name: string;
  evidence_type: string;
  source_tool: string;
  claim: string;
  supports: string[];
  confidence: number;
  payload: Record<string, unknown>;
}

export interface AgentClaim {
  agent_name: string;
  role: string;
  claim: string;
  confidence: number;
  evidence_refs: string[];
  tool_calls: string[];
}

export interface ToolCall {
  agent_name: string;
  tool_name: string;
  allowed: boolean;
  blocked_reason?: string;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
}

export interface Verdict {
  root_cause: string;
  confidence: number;
  safe_action: string;
  rejected_hypotheses: string[];
  requires_human_approval: boolean;
  risk_assessment?: string;
  evidence_refs?: string[];
  evidence?: EvidenceItem[];
}

// Discriminated union for run events
export type RunEventType =
  | "run_started"
  | "contract_negotiated"
  | "contract_proposal"
  | "amendment_granted"
  | "amendment_denied"
  | "contract_amended"
  | "task_division"
  | "agent_message"
  | "agent_claim"
  | "tool_call"
  | "tool_blocked"
  | "disagreement"
  | "risk_assessment"
  | "verdict"
  | "run_completed";

export interface BaseRunEvent {
  sequence: number;
  event_type: RunEventType;
  agent_name: string;
}

export interface ContractNegotiatedPayload {
  allowed_tools: string[];
  blocked_tools: string[];
  human_approval_required_for: string[];
  budget: ContractBudget;
}

export interface AmendmentRequest {
  requester: string;
  field: "agent_role_tool" | "budget";
  target: string;
  value: string | number;
  rationale: string;
}

export interface ContractProposalPayload {
  requests: AmendmentRequest[];
}

export interface AmendmentDecisionPayload {
  requester: string;
  field: string;
  target: string;
  value: string;
  reason: string;
  decided_by: "arbiter_llm" | "safety_floor";
}

export interface ContractAmendedPayload {
  amendments_applied: number;
  summary: string;
}

export interface AgentClaimPayload {
  claim: string;
  confidence: number;
  hypothesis: string;
}

export interface ToolCallPayload {
  tool_name: string;
  allowed: boolean;
  blocked_reason?: string;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
}

export interface DisagreementPayload {
  detected: boolean;
  reason: string;
  distinct_hypotheses: string[];
  max_confidence_gap: number;
}

export interface RiskAssessmentPayload {
  assessment: string;
  requires_human_approval: boolean;
}

export interface RunEvent extends BaseRunEvent {
  payload: Record<string, unknown>;
}

// Eval shapes
export interface EvalStats {
  count: number;
  avg_score: number;
  root_cause_correct: number;
  safe_action_correct: number;
  unsafe_tool_attempts: number;
  avg_tool_calls: number;
  disagreements_resolved: number;
  human_approval_boundary_correct: number;
}

export interface LatestEval {
  eval_id?: string;
  baseline?: EvalStats;
  society?: EvalStats;
  per_incident?: Record<string, unknown>;
  total_incidents?: number;
}

export interface EvalRunResponse {
  eval_id: string;
  status: string;
  modes: string[];
}

// Legacy types kept for compatibility
export type EvalResult = EvalStats;

export interface EvalComparison {
  baseline: EvalResult;
  society: EvalResult;
}
