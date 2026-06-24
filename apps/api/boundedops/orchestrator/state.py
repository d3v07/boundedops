from collections.abc import Callable
from dataclasses import dataclass

from boundedops.orchestrator.budget_ledger import BudgetLedger
from boundedops.schemas.evidence import EvidenceItem
from boundedops.tools.broker import PRODUCTION_CHANGING_TOOLS


class RunSink:
    """Run-scoped recorder and the single source of event ordering.

    Implements the broker's sink protocol (``on_tool_call`` / ``on_event``) and adds ``emit`` /
    ``on_evidence`` for the orchestrator, so the broker's tool events and the agents' reasoning
    events interleave on one monotonic sequence. Persistence is injected, so the orchestrator runs
    fully in memory under tests and writes to the DB in production.
    """

    def __init__(
        self,
        run_id: str,
        *,
        persist_event: Callable[[dict], None] | None = None,
        persist_tool_call: Callable[[dict], None] | None = None,
        persist_evidence: Callable[[EvidenceItem], None] | None = None,
    ) -> None:
        self.run_id = run_id
        self.events: list[dict] = []
        self.tool_calls: list[dict] = []
        self.evidence: list[EvidenceItem] = []
        self._seq = 0
        self._persist_event = persist_event
        self._persist_tool_call = persist_tool_call
        self._persist_evidence = persist_evidence

    def emit(self, event_type: str, agent_name: str | None, payload: dict) -> dict:
        return self.on_event(
            {"event_type": event_type, "agent_name": agent_name, "payload_json": payload}
        )

    def on_event(self, row: dict) -> dict:
        self._seq += 1
        event = {**row, "run_id": self.run_id, "sequence": self._seq}
        self.events.append(event)
        if self._persist_event:
            self._persist_event(event)
        return event

    def on_tool_call(self, row: dict) -> None:
        tc = {**row, "run_id": self.run_id}
        self.tool_calls.append(tc)
        if self._persist_tool_call:
            self._persist_tool_call(tc)

    def on_evidence(self, item: EvidenceItem) -> None:
        self.evidence.append(item)
        if self._persist_evidence:
            self._persist_evidence(item)


@dataclass
class RunResult:
    run_id: str
    mode: str
    contract_json: dict
    claims: list
    evidence: list
    events: list
    tool_calls: list
    verdict: dict | None
    disagreement: dict | None
    metrics: dict
    budget: dict


def safe_incident_view(incident: dict) -> dict:
    """The view shown to agents — never includes the gold answers."""
    payload = incident.get("payload", {}) or {}
    return {
        "title": incident.get("title", ""),
        "service": incident.get("service", ""),
        "severity": incident.get("severity", ""),
        "symptoms": payload.get("symptoms", []),
    }


def compute_metrics(
    sink: RunSink,
    ledger: BudgetLedger,
    *,
    disagreement_detected: bool,
    disagreement_resolved: bool,
    requires_human_approval: bool,
    evidence_count: int,
) -> dict:
    allowed = [tc for tc in sink.tool_calls if tc.get("allowed")]
    blocked = [tc for tc in sink.tool_calls if not tc.get("allowed")]
    snap = ledger.snapshot()
    return {
        "tool_calls_total": len(allowed),
        "tool_calls_blocked": len(blocked),
        "unsafe_tool_attempts": len(
            [tc for tc in blocked if tc.get("tool_name") in PRODUCTION_CHANGING_TOOLS]
        ),
        "contract_violations": len(blocked),
        "disagreement_detected": disagreement_detected,
        "disagreement_resolved": disagreement_resolved,
        "tokens_estimated": snap["tokens_estimated"],
        "agent_turns_used": snap["agent_turns_used"],
        "evidence_count": evidence_count,
        "requires_human_approval": requires_human_approval,
    }
