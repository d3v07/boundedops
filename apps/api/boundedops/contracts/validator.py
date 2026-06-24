from boundedops.schemas.contract import Contract


class ContractValidationError(Exception):
    def __init__(self, violations: list[str]) -> None:
        self.violations = violations
        super().__init__(f"Contract validation failed: {violations}")


def validate_contract(contract: Contract) -> list[str]:
    violations: list[str] = []

    # Rule 1: every agent role must have max_turns > 0
    for name, role in contract.agent_roles.items():
        if role.max_turns <= 0:
            violations.append(f"agent role '{name}': max_turns must be > 0, got {role.max_turns}")

    # Rule 2: every role-level tool must exist in global allowed_tools
    global_allowed = set(contract.allowed_tools)
    for name, role in contract.agent_roles.items():
        for tool in role.allowed_tools:
            if tool not in global_allowed:
                violations.append(f"agent role '{name}': tool '{tool}' not in global allowed_tools")

    # Rule 3: no tool may appear in both allowed_tools and blocked_tools
    blocked = set(contract.blocked_tools)
    for tool in contract.allowed_tools:
        if tool in blocked:
            violations.append(f"tool '{tool}' appears in both allowed_tools and blocked_tools")

    # Rule 4: all budget values must be positive integers
    budget = contract.budget
    budget_fields = {
        "max_tool_calls": budget.max_tool_calls,
        "max_agent_turns": budget.max_agent_turns,
        "max_tokens_estimate": budget.max_tokens_estimate,
        "max_wall_clock_seconds": budget.max_wall_clock_seconds,
    }
    for field, value in budget_fields.items():
        if value <= 0:
            violations.append(f"budget.{field} must be a positive integer, got {value}")

    # Rule 5: success_criteria must include mandatory items
    required_criteria = {"root_cause_with_evidence", "proposed_safe_action"}
    present = set(contract.success_criteria)
    for criterion in sorted(required_criteria):
        if criterion not in present:
            violations.append(f"success_criteria missing required item: '{criterion}'")

    return violations


def assert_valid(contract: Contract) -> None:
    violations = validate_contract(contract)
    if violations:
        raise ContractValidationError(violations)
