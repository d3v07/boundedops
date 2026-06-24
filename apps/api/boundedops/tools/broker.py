import inspect
from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol

from boundedops.config import get_logger
from boundedops.contracts.enforcer import ContractEnforcer
from boundedops.orchestrator.budget_ledger import BudgetLedger
from boundedops.tools.draft_status_update import draft_status_update
from boundedops.tools.explain_query import explain_query
from boundedops.tools.inspect_deploy_diff import inspect_deploy_diff
from boundedops.tools.query_metrics import query_metrics
from boundedops.tools.read_logs import read_logs
from boundedops.tools.search_runbook import search_runbook

logger = get_logger("tool_broker")

TOOL_REGISTRY: dict[str, Callable[..., dict]] = {
    "read_logs": read_logs,
    "query_metrics": query_metrics,
    "inspect_deploy_diff": inspect_deploy_diff,
    "explain_query": explain_query,
    "search_runbook": search_runbook,
    "draft_status_update": draft_status_update,
}

# Production-changing tools mapped to their human-approval category.
PRODUCTION_CHANGING_TOOLS: dict[str, str] = {
    "execute_rollback": "rollback",
    "modify_database": "database_change",
    "restart_service": "service_restart",
    "change_traffic_split": "traffic_shift",
}


def _filter_input(fn: Callable, tool_input: dict) -> dict:
    """Keep only the keys the tool actually accepts (the first positional `world` is supplied by the
    broker). Tools that accept **kwargs receive the input unchanged."""
    params = inspect.signature(fn).parameters
    if any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()):
        return tool_input
    accepted = {name for name in params if name != "world"}
    return {k: v for k, v in tool_input.items() if k in accepted}


@dataclass(frozen=True)
class BrokerResult:
    allowed: bool
    agent_name: str
    tool_name: str
    output: dict | None
    blocked_reason: str | None
    requires_human_approval: bool


class BrokerSink(Protocol):
    def on_tool_call(self, row: dict) -> None: ...

    def on_event(self, row: dict) -> None: ...


class ToolBroker:
    """The single choke point for all tool use.

    Agents never call tools directly; they submit requests here. Every request —
    allowed or blocked — is enforced against the ARCL contract, the budget ledger,
    and the safety policy, then logged as a tool_call row and an event.
    """

    def __init__(
        self,
        run_id: str,
        enforcer: ContractEnforcer,
        ledger: BudgetLedger,
        world: dict,
        sink: BrokerSink | None = None,
    ) -> None:
        self._run_id = run_id
        self._enforcer = enforcer
        self._ledger = ledger
        self._world = world
        self._sink = sink
        self._sequence = 0

    def request_tool_call(
        self, agent_name: str, tool_name: str, tool_input: dict | None = None
    ) -> BrokerResult:
        tool_input = dict(tool_input or {})

        decision = self._enforcer.check_tool_allowed(agent_name, tool_name)
        if not decision.allowed:
            return self._block(agent_name, tool_name, tool_input, decision.reason)

        budget = self._ledger.can_make_tool_call()
        if not budget.allowed:
            return self._block(agent_name, tool_name, tool_input, budget.reason)

        if tool_name in PRODUCTION_CHANGING_TOOLS:
            return self._block(
                agent_name,
                tool_name,
                tool_input,
                f"'{tool_name}' is a production-changing action",
            )

        fn = TOOL_REGISTRY.get(tool_name)
        if fn is None:
            return self._block(agent_name, tool_name, tool_input, f"unknown tool '{tool_name}'")

        # LLM-proposed inputs are untrusted: drop unexpected keys and never let a tool error crash
        # the run. A failed tool returns an error payload the agent can react to next turn.
        try:
            output = fn(self._world, **_filter_input(fn, tool_input))
        except Exception as exc:
            output = {"error": f"tool '{tool_name}' failed: {exc}"}
            logger.warning("tool_error", agent=agent_name, tool=tool_name, error=str(exc))
        self._ledger.record_tool_call()
        self._record(agent_name, tool_name, tool_input, allowed=True, output=output, reason=None)
        logger.info("tool_call", agent=agent_name, tool=tool_name, allowed=True)
        return BrokerResult(
            allowed=True,
            agent_name=agent_name,
            tool_name=tool_name,
            output=output,
            blocked_reason=None,
            requires_human_approval=False,
        )

    def _block(
        self,
        agent_name: str,
        tool_name: str,
        tool_input: dict,
        reason: str | None,
    ) -> BrokerResult:
        requires_human_approval = tool_name in PRODUCTION_CHANGING_TOOLS
        if requires_human_approval:
            category = PRODUCTION_CHANGING_TOOLS[tool_name]
            reason = f"Blocked by ARCL contract: {reason}; {category} requires human approval"
        self._record(agent_name, tool_name, tool_input, allowed=False, output=None, reason=reason)
        logger.warning("tool_blocked", agent=agent_name, tool=tool_name, reason=reason)
        return BrokerResult(
            allowed=False,
            agent_name=agent_name,
            tool_name=tool_name,
            output=None,
            blocked_reason=reason,
            requires_human_approval=requires_human_approval,
        )

    def _record(
        self,
        agent_name: str,
        tool_name: str,
        tool_input: dict,
        *,
        allowed: bool,
        output: dict | None,
        reason: str | None,
    ) -> None:
        self._sequence += 1
        if self._sink is None:
            return
        self._sink.on_tool_call(
            {
                "run_id": self._run_id,
                "agent_name": agent_name,
                "tool_name": tool_name,
                "allowed": allowed,
                "blocked_reason": reason,
                "input_json": tool_input,
                "output_json": output,
            }
        )
        self._sink.on_event(
            {
                "run_id": self._run_id,
                "sequence": self._sequence,
                "event_type": "tool_call" if allowed else "tool_blocked",
                "agent_name": agent_name,
                "payload_json": {
                    "tool_name": tool_name,
                    "allowed": allowed,
                    "blocked_reason": reason,
                    "input": tool_input,
                    "output": output,
                },
            }
        )
