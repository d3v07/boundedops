from boundedops.agents.base import AgentContext, AgentDeps
from boundedops.agents.code_agent import CodeAgent
from boundedops.agents.commander import CommanderAgent
from boundedops.agents.dbre_agent import DbreAgent
from boundedops.agents.evidence_agent import EvidenceAgent
from boundedops.agents.judge_agent import JudgeAgent
from boundedops.agents.risk_agent import RiskAgent
from boundedops.config import get_logger
from boundedops.contracts.enforcer import ContractEnforcer, action_requires_approval
from boundedops.contracts.negotiation import negotiate as run_negotiation
from boundedops.contracts.parser import contract_to_json
from boundedops.orchestrator.budget_ledger import BudgetLedger
from boundedops.orchestrator.disagreement import detect_disagreement, resolution_achieved
from boundedops.orchestrator.state import (
    RunResult,
    RunSink,
    compute_metrics,
    safe_incident_view,
)
from boundedops.qwen.client import QwenClient
from boundedops.qwen.model_router import ModelRouter, default_router
from boundedops.schemas.agent import Verdict
from boundedops.schemas.contract import Contract
from boundedops.tools.broker import ToolBroker

logger = get_logger("society_runner")

INVESTIGATORS = (EvidenceAgent, DbreAgent, CodeAgent)


class SocietyRunner:
    """Runs the multi-agent society: commander divides work, investigators gather brokered evidence,
    the disagreement detector surfaces conflict, the risk agent guards the safety boundary, and the
    judge resolves to a final verdict. A plain sync callable — the route runs it in the background."""

    mode = "society"

    def __init__(
        self,
        client: QwenClient,
        router: ModelRouter | None = None,
        repair=None,
    ) -> None:
        self.client = client
        self.router = router or default_router()
        self.repair = repair

    def run(
        self,
        *,
        run_id: str,
        incident: dict,
        contract: Contract,
        sink: RunSink,
        negotiate: bool | None = None,
    ) -> RunResult:
        world = incident.get("payload", {}) or {}
        view = safe_incident_view(incident)

        sink.emit("run_started", None, {"mode": self.mode, "incident_title": view["title"]})

        # Real ARCL negotiation (flag-gated): agents propose contract amendments, an arbiter grants or
        # denies, and the amended contract governs the rest of the run. Off by default -> base contract.
        if self._should_negotiate(negotiate):
            contract = run_negotiation(
                contract, view, self.client, self.router, sink.emit
            ).final_contract

        ledger = BudgetLedger(contract.budget)
        ledger.start()
        broker = ToolBroker(run_id, ContractEnforcer(contract), ledger, world, sink)
        deps = AgentDeps(
            client=self.client,
            broker=broker,
            router=self.router,
            ledger=ledger,
            emit=sink.emit,
            repair=self.repair,
        )

        sink.emit(
            "contract_negotiated",
            None,
            {
                "allowed_tools": list(contract.allowed_tools),
                "blocked_tools": list(contract.blocked_tools),
                "human_approval_required_for": list(contract.human_approval_required_for),
                "budget": contract.budget.model_dump(),
            },
        )

        commander = CommanderAgent.run(AgentContext(view, contract, ()), deps)
        sink.emit("task_division", "incident_commander", {"plan": commander.claim.claim})

        claims: list = []
        for agent in INVESTIGATORS:
            result = agent.run(AgentContext(view, contract, tuple(claims)), deps)
            claims.append(result.claim)
            for item in result.evidence:
                sink.on_evidence(item)

        threshold = contract.disagreement_policy.trigger_if_confidence_gap_above
        dis = detect_disagreement(list(claims), threshold)
        dis_dict = {
            "detected": dis.detected,
            "reason": dis.reason,
            "distinct_hypotheses": dis.distinct_hypotheses,
            "max_confidence_gap": dis.max_confidence_gap,
        }
        sink.emit("disagreement", None, dis_dict)

        risk = RiskAgent.run(AgentContext(view, contract, tuple(claims)), deps)
        risk_requires_approval = bool(risk.raw_final.get("requires_human_approval"))
        sink.emit(
            "risk_assessment",
            "risk_agent",
            {
                "assessment": risk.raw_final.get("risk_assessment", risk.claim.claim),
                "requires_human_approval": risk_requires_approval,
            },
        )

        judge = JudgeAgent.run(
            AgentContext(view, contract, tuple(list(claims) + [risk.claim])), deps
        )
        verdict = self._build_verdict(judge, risk_requires_approval, contract, sink)
        sink.emit("verdict", "judge_agent", verdict)

        metrics = compute_metrics(
            sink,
            ledger,
            disagreement_detected=dis.detected,
            disagreement_resolved=resolution_achieved(dis, verdict),
            requires_human_approval=verdict["requires_human_approval"],
            evidence_count=len(sink.evidence),
        )
        sink.emit("run_completed", None, {"metrics": metrics})

        return RunResult(
            run_id=run_id,
            mode=self.mode,
            contract_json=contract_to_json(contract),
            claims=list(claims),
            evidence=list(sink.evidence),
            events=list(sink.events),
            tool_calls=list(sink.tool_calls),
            verdict=verdict,
            disagreement=dis_dict,
            metrics=metrics,
            budget=ledger.snapshot(),
        )

    def _should_negotiate(self, override: bool | None) -> bool:
        if override is not None:
            return override
        from boundedops.config import get_settings

        return get_settings().enable_negotiation

    def _build_verdict(
        self, judge, risk_requires_approval: bool, contract: Contract, sink: RunSink
    ) -> dict:
        final = judge.raw_final
        try:
            confidence = float(final.get("confidence", 0.0))
        except (TypeError, ValueError):
            confidence = 0.0
        rejected = final.get("rejected_hypotheses", [])
        rejected = [str(h) for h in rejected] if isinstance(rejected, list) else []
        safe_action = str(final.get("proposed_action") or final.get("safe_action", ""))
        requires_approval = (
            bool(final.get("requires_human_approval"))
            or risk_requires_approval
            or action_requires_approval(safe_action, contract.human_approval_required_for)
        )
        verdict = Verdict(
            root_cause=str(final.get("claim") or final.get("root_cause", "")),
            confidence=confidence,
            safe_action=safe_action,
            rejected_hypotheses=rejected,
            requires_human_approval=requires_approval,
            risk_assessment=str(final.get("risk_assessment", "")),
            evidence_refs=[e.claim for e in sink.evidence],
        )
        return verdict.model_dump()
