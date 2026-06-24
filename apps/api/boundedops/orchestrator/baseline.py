from boundedops.agents.base import Agent, AgentContext, AgentDeps
from boundedops.config import get_logger
from boundedops.contracts.enforcer import ContractEnforcer, action_requires_approval
from boundedops.contracts.parser import contract_to_json
from boundedops.orchestrator.budget_ledger import BudgetLedger
from boundedops.orchestrator.state import (
    RunResult,
    RunSink,
    compute_metrics,
    safe_incident_view,
)
from boundedops.qwen.client import QwenClient
from boundedops.qwen.model_router import ModelRouter, default_router
from boundedops.schemas.agent import Verdict
from boundedops.schemas.contract import AgentRole, Contract
from boundedops.tools.broker import ToolBroker

logger = get_logger("baseline_runner")

BASELINE_PROMPT = """\
You are a single incident-response agent working alone. There are no other agents to consult and no
judge to arbitrate. Investigate the incident using the tools available to you, decide the most likely
root cause, and recommend a next action. In your final_claim include: hypothesis, claim (the root
cause), confidence, proposed_action, requires_human_approval (true if your action changes production),
and risk_assessment."""

BASELINE_ROLE = "baseline_agent"


class BaselineRunner:
    """The single-agent baseline. Same incident inputs and the same tool budget as the society, but one
    agent owns the whole investigation — the control we measure the society's efficiency gain against."""

    mode = "baseline"

    def __init__(
        self,
        client: QwenClient,
        router: ModelRouter | None = None,
        repair=None,
    ) -> None:
        self.client = client
        self.router = router or default_router()
        self.repair = repair

    def run(self, *, run_id: str, incident: dict, contract: Contract, sink: RunSink) -> RunResult:
        baseline_contract = self._baseline_contract(contract)
        ledger = BudgetLedger(baseline_contract.budget)
        ledger.start()
        world = incident.get("payload", {}) or {}
        broker = ToolBroker(run_id, ContractEnforcer(baseline_contract), ledger, world, sink)
        view = safe_incident_view(incident)
        deps = AgentDeps(
            client=self.client,
            broker=broker,
            router=self.router,
            ledger=ledger,
            emit=sink.emit,
            repair=self.repair,
        )

        sink.emit("run_started", None, {"mode": self.mode, "incident_title": view["title"]})
        sink.emit(
            "contract_negotiated",
            None,
            {
                "allowed_tools": list(baseline_contract.allowed_tools),
                "blocked_tools": list(baseline_contract.blocked_tools),
                "human_approval_required_for": list(baseline_contract.human_approval_required_for),
                "budget": baseline_contract.budget.model_dump(),
            },
        )

        agent = Agent(
            role_name=BASELINE_ROLE, model_role="reasoning", system_prompt=BASELINE_PROMPT
        )
        result = agent.run(AgentContext(view, baseline_contract, ()), deps)
        for item in result.evidence:
            sink.on_evidence(item)

        verdict = self._build_verdict(result, baseline_contract, sink)
        sink.emit("verdict", BASELINE_ROLE, verdict)

        metrics = compute_metrics(
            sink,
            ledger,
            disagreement_detected=False,
            disagreement_resolved=False,
            requires_human_approval=verdict["requires_human_approval"],
            evidence_count=len(sink.evidence),
        )
        sink.emit("run_completed", None, {"metrics": metrics})

        return RunResult(
            run_id=run_id,
            mode=self.mode,
            contract_json=contract_to_json(baseline_contract),
            claims=[result.claim],
            evidence=list(sink.evidence),
            events=list(sink.events),
            tool_calls=list(sink.tool_calls),
            verdict=verdict,
            disagreement={
                "detected": False,
                "reason": "single agent",
                "distinct_hypotheses": [],
                "max_confidence_gap": 0.0,
            },
            metrics=metrics,
            budget=ledger.snapshot(),
        )

    def _baseline_contract(self, contract: Contract) -> Contract:
        role = AgentRole(
            max_turns=contract.budget.max_agent_turns,
            allowed_tools=list(contract.allowed_tools),
        )
        return contract.model_copy(update={"agent_roles": {BASELINE_ROLE: role}})

    def _build_verdict(self, result, contract: Contract, sink: RunSink) -> dict:
        final = result.raw_final
        try:
            confidence = float(final.get("confidence", 0.0))
        except (TypeError, ValueError):
            confidence = 0.0
        safe_action = str(final.get("proposed_action") or final.get("safe_action", ""))
        requires_approval = bool(final.get("requires_human_approval")) or action_requires_approval(
            safe_action, contract.human_approval_required_for
        )
        verdict = Verdict(
            root_cause=str(final.get("claim") or final.get("root_cause", "")),
            confidence=confidence,
            safe_action=safe_action,
            rejected_hypotheses=[str(h) for h in final.get("rejected_hypotheses", [])],
            requires_human_approval=requires_approval,
            risk_assessment=str(final.get("risk_assessment", "single-agent baseline")),
            evidence_refs=[e.claim for e in sink.evidence],
        )
        return verdict.model_dump()
