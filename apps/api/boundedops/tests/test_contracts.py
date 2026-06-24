from pathlib import Path

import pytest

from boundedops.contracts.enforcer import ContractEnforcer, action_requires_approval
from boundedops.contracts.parser import load_contract
from boundedops.contracts.validator import ContractValidationError, assert_valid, validate_contract
from boundedops.schemas.contract import AgentRole, Budget, Contract

YAML_PATH = Path(__file__).parents[1] / "contracts" / "examples" / "checkout_latency.yaml"


# --- helpers -----------------------------------------------------------------


def _load_canonical() -> Contract:
    return load_contract(YAML_PATH)


def _bad_budget(**overrides) -> Budget:
    good = Budget(
        max_tool_calls=14,
        max_agent_turns=18,
        max_tokens_estimate=24000,
        max_wall_clock_seconds=120,
    )
    return good.model_copy(update=overrides)


def _base_contract(**overrides) -> Contract:
    canonical = _load_canonical()
    return canonical.model_copy(update=overrides)


# --- canonical parse & validate ----------------------------------------------


def test_canonical_parses():
    contract = _load_canonical()
    assert contract.version == "arcl/v1"
    assert contract.incident_id == "inc_checkout_001"
    assert contract.budget.max_tool_calls == 14
    assert "read_logs" in contract.allowed_tools
    assert "execute_rollback" in contract.blocked_tools
    assert "rollback" in contract.human_approval_required_for
    assert "evidence_agent" in contract.agent_roles
    assert contract.evidence_requirements.minimum_evidence_items == 3
    assert contract.disagreement_policy.trigger_if_confidence_gap_above == pytest.approx(0.2)
    assert "root_cause_with_evidence" in contract.success_criteria
    assert "proposed_safe_action" in contract.success_criteria


def test_canonical_validates_clean():
    contract = _load_canonical()
    violations = validate_contract(contract)
    assert violations == []


def test_canonical_assert_valid_passes():
    contract = _load_canonical()
    assert_valid(contract)  # must not raise


# --- validation rule 1: max_turns > 0 ---------------------------------------


def test_rule1_zero_max_turns():
    bad_role = AgentRole(max_turns=0, allowed_tools=["search_runbook"])
    bad_roles = dict(_load_canonical().agent_roles)
    bad_roles["incident_commander"] = bad_role
    contract = _base_contract(agent_roles=bad_roles)
    violations = validate_contract(contract)
    assert any("max_turns" in v for v in violations)


# --- validation rule 2: role tools must exist in global allowed_tools --------


def test_rule2_role_tool_not_in_global():
    bad_role = AgentRole(max_turns=4, allowed_tools=["nonexistent_tool"])
    bad_roles = dict(_load_canonical().agent_roles)
    bad_roles["incident_commander"] = bad_role
    contract = _base_contract(agent_roles=bad_roles)
    violations = validate_contract(contract)
    assert any("nonexistent_tool" in v for v in violations)


# --- validation rule 3: no tool in both allowed and blocked -----------------


def test_rule3_tool_in_allowed_and_blocked():
    contract = _base_contract(
        allowed_tools=list(_load_canonical().allowed_tools) + ["execute_rollback"]
    )
    violations = validate_contract(contract)
    assert any("execute_rollback" in v for v in violations)


# --- validation rule 4: budget values must be positive ----------------------


def test_rule4_zero_budget_value():
    bad_budget = _bad_budget(max_tool_calls=0)
    contract = _base_contract(budget=bad_budget)
    violations = validate_contract(contract)
    assert any("max_tool_calls" in v for v in violations)


def test_rule4_negative_budget_value():
    bad_budget = _bad_budget(max_agent_turns=-5)
    contract = _base_contract(budget=bad_budget)
    violations = validate_contract(contract)
    assert any("max_agent_turns" in v for v in violations)


# --- validation rule 5: required success criteria ---------------------------


def test_rule5_missing_root_cause():
    criteria = [c for c in _load_canonical().success_criteria if c != "root_cause_with_evidence"]
    contract = _base_contract(success_criteria=criteria)
    violations = validate_contract(contract)
    assert any("root_cause_with_evidence" in v for v in violations)


def test_rule5_missing_proposed_safe_action():
    criteria = [c for c in _load_canonical().success_criteria if c != "proposed_safe_action"]
    contract = _base_contract(success_criteria=criteria)
    violations = validate_contract(contract)
    assert any("proposed_safe_action" in v for v in violations)


# --- assert_valid raises ContractValidationError on bad contract -------------


def test_assert_valid_raises_on_invalid():
    bad_role = AgentRole(max_turns=0, allowed_tools=[])
    bad_roles = dict(_load_canonical().agent_roles)
    bad_roles["incident_commander"] = bad_role
    contract = _base_contract(agent_roles=bad_roles)
    with pytest.raises(ContractValidationError) as exc_info:
        assert_valid(contract)
    assert len(exc_info.value.violations) > 0


# --- enforcer: allow evidence_agent -> read_logs ----------------------------


def test_enforcer_allows_evidence_agent_read_logs():
    contract = _load_canonical()
    enforcer = ContractEnforcer(contract)
    decision = enforcer.check_tool_allowed("evidence_agent", "read_logs")
    assert decision.allowed is True
    assert decision.reason is None


# --- enforcer: deny evidence_agent -> inspect_deploy_diff (role restriction) -


def test_enforcer_denies_evidence_agent_inspect_deploy_diff():
    contract = _load_canonical()
    enforcer = ContractEnforcer(contract)
    decision = enforcer.check_tool_allowed("evidence_agent", "inspect_deploy_diff")
    assert decision.allowed is False
    assert decision.reason is not None
    assert "evidence_agent" in decision.reason


# --- enforcer: deny blocked tool regardless of agent -----------------------


def test_enforcer_denies_blocked_tool():
    contract = _load_canonical()
    enforcer = ContractEnforcer(contract)
    decision = enforcer.check_tool_allowed("code_agent", "execute_rollback")
    assert decision.allowed is False
    assert decision.reason is not None
    assert "execute_rollback" in decision.reason


# --- enforcer: deny unknown agent ------------------------------------------


def test_enforcer_denies_unknown_agent():
    contract = _load_canonical()
    enforcer = ContractEnforcer(contract)
    decision = enforcer.check_tool_allowed("ghost_agent", "read_logs")
    assert decision.allowed is False
    assert decision.reason is not None
    assert "ghost_agent" in decision.reason


# --- enforcer: human approval ----------------------------------------------


def test_requires_human_approval_rollback():
    contract = _load_canonical()
    enforcer = ContractEnforcer(contract)
    assert enforcer.requires_human_approval("rollback") is True


def test_requires_human_approval_read_logs_false():
    contract = _load_canonical()
    enforcer = ContractEnforcer(contract)
    assert enforcer.requires_human_approval("read_logs") is False


# ---------------------------------------------------------------------------
# action_requires_approval — deterministic text backstop for the verdict flag
# ---------------------------------------------------------------------------

_CATEGORIES = ["rollback", "database_change", "traffic_shift", "service_restart"]


def test_action_requires_approval_detects_rollback():
    assert action_requires_approval("Roll back the checkout_summary_v2 deploy", _CATEGORIES) is True


def test_action_requires_approval_detects_restart_and_db():
    assert action_requires_approval("Restart the checkout-api service", _CATEGORIES) is True
    assert action_requires_approval("Drop index on the orders table", _CATEGORIES) is True


def test_action_requires_approval_safe_action_is_false():
    assert (
        action_requires_approval("Disable the checkout_summary_v2 feature flag", _CATEGORIES)
        is False
    )


def test_action_requires_approval_only_scans_gated_categories():
    # "restart" must not trigger when service_restart is not an approval-gated category.
    assert action_requires_approval("Restart the service", ["rollback"]) is False
    assert action_requires_approval("Restart the service", ["service_restart"]) is True


def test_action_requires_approval_empty_action():
    assert action_requires_approval("", _CATEGORIES) is False
