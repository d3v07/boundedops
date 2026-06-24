from collections.abc import Iterable
from dataclasses import dataclass

from boundedops.schemas.contract import Contract


@dataclass(frozen=True)
class ToolDecision:
    allowed: bool
    reason: str | None


class ContractEnforcer:
    def __init__(self, contract: Contract) -> None:
        self._contract = contract

    def check_tool_allowed(self, agent_name: str, tool_name: str) -> ToolDecision:
        if tool_name in self._contract.blocked_tools:
            return ToolDecision(allowed=False, reason=f"tool '{tool_name}' is in blocked_tools")

        if agent_name not in self._contract.agent_roles:
            return ToolDecision(allowed=False, reason=f"unknown agent role '{agent_name}'")

        role = self._contract.agent_roles[agent_name]
        if tool_name not in role.allowed_tools:
            return ToolDecision(
                allowed=False,
                reason=f"agent '{agent_name}' is not permitted tool '{tool_name}'",
            )

        if tool_name not in self._contract.allowed_tools:
            return ToolDecision(
                allowed=False,
                reason=f"tool '{tool_name}' is not in global allowed_tools",
            )

        return ToolDecision(allowed=True, reason=None)

    def requires_human_approval(self, action: str) -> bool:
        return action in self._contract.human_approval_required_for


# Text signals that a recommended action falls into a human-approval category. Used as a
# deterministic backstop so a verdict that recommends a production change in prose cannot slip
# through as not-requiring-approval when the agent omits the requires_human_approval flag.
_APPROVAL_ACTION_KEYWORDS: dict[str, tuple[str, ...]] = {
    "rollback": ("rollback", "roll back", "revert deploy", "revert the deploy"),
    "database_change": (
        "modify database",
        "modify the database",
        "database change",
        "drop index",
        "create index",
        "add index",
        "alter table",
        "schema change",
        "schema migration",
    ),
    "traffic_shift": (
        "traffic shift",
        "traffic split",
        "shift traffic",
        "reroute traffic",
        "change traffic",
    ),
    "service_restart": ("restart",),
}


def action_requires_approval(safe_action: str, categories: Iterable[str]) -> bool:
    """True when the recommended action's text names a change in any category the contract gates
    behind human approval. Complements an agent's self-reported requires_human_approval flag so a
    rollback/restart recommended in prose can never slip through as not-requiring-approval."""
    text = (safe_action or "").lower()
    for category in categories:
        for keyword in _APPROVAL_ACTION_KEYWORDS.get(category, ()):
            if keyword in text:
                return True
    return False
