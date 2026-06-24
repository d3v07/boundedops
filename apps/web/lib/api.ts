import type {
  IncidentSummary,
  Incident,
  Run,
  RunCreated,
  RunListItem,
  RunApproval,
  RunRollout,
  Contract,
  EvidenceItem,
  Verdict,
  RunEvent,
  LatestEval,
  EvalRunResponse,
} from "@/types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`API ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export function getIncidents(): Promise<IncidentSummary[]> {
  return apiFetch<IncidentSummary[]>("/api/incidents");
}

export function getIncident(id: string): Promise<Incident> {
  return apiFetch<Incident>(`/api/incidents/${id}`);
}

export function createRun(body: {
  incident_id: string;
  mode: "baseline" | "society";
}): Promise<RunCreated> {
  return apiFetch<RunCreated>("/api/runs", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function getRun(runId: string): Promise<Run> {
  return apiFetch<Run>(`/api/runs/${runId}`);
}

export function listRuns(): Promise<RunListItem[]> {
  return apiFetch<RunListItem[]>("/api/runs");
}

export function createApproval(
  runId: string,
  body: { decision: "approved" | "rejected"; reason?: string },
): Promise<RunApproval> {
  return apiFetch<RunApproval>(`/api/runs/${runId}/approval`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function createRollout(
  runId: string,
  body: { stage: "sandbox" | "production" },
): Promise<RunRollout> {
  return apiFetch<RunRollout>(`/api/runs/${runId}/rollout`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function getRunEvents(runId: string): Promise<RunEvent[]> {
  return apiFetch<RunEvent[]>(`/api/runs/${runId}/events`);
}

export function getRunContract(runId: string): Promise<Contract> {
  return apiFetch<Contract>(`/api/runs/${runId}/contract`);
}

export function getRunEvidence(runId: string): Promise<EvidenceItem[]> {
  return apiFetch<EvidenceItem[]>(`/api/runs/${runId}/evidence`);
}

export function getRunVerdict(runId: string): Promise<Verdict> {
  return apiFetch<Verdict>(`/api/runs/${runId}/verdict`);
}

export function runEval(body?: {
  limit?: number;
  modes?: string[];
}): Promise<EvalRunResponse> {
  return apiFetch<EvalRunResponse>("/api/evals/run", {
    method: "POST",
    body: JSON.stringify(body ?? {}),
  });
}

export function getLatestEval(): Promise<LatestEval> {
  return apiFetch<LatestEval>("/api/evals/latest");
}
