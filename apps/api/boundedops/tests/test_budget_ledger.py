import pytest

from boundedops.orchestrator.budget_ledger import BudgetDecision, BudgetLedger
from boundedops.schemas.contract import Budget


def _budget(**overrides) -> Budget:
    base = Budget(
        max_tool_calls=14,
        max_agent_turns=18,
        max_tokens_estimate=24000,
        max_wall_clock_seconds=120,
    )
    return base.model_copy(update=overrides)


class FakeClock:
    def __init__(self, start: float = 0.0) -> None:
        self._now = start

    def __call__(self) -> float:
        return self._now

    def advance(self, seconds: float) -> None:
        self._now += seconds


# --- BudgetDecision -----------------------------------------------------------


def test_budget_decision_is_frozen():
    decision = BudgetDecision(allowed=True, reason=None)
    with pytest.raises((AttributeError, TypeError)):
        decision.allowed = False  # type: ignore[misc]


def test_budget_decision_allowed_has_no_reason():
    decision = BudgetDecision(allowed=True, reason=None)
    assert decision.allowed is True
    assert decision.reason is None


def test_budget_decision_denied_has_reason():
    decision = BudgetDecision(allowed=False, reason="tool call budget exhausted (14/14)")
    assert decision.allowed is False
    assert "14/14" in decision.reason


# --- fresh ledger allows everything ------------------------------------------


def test_fresh_ledger_allows_tool_call():
    ledger = BudgetLedger(_budget())
    ledger.start()
    decision = ledger.can_make_tool_call()
    assert decision.allowed is True
    assert decision.reason is None


def test_fresh_ledger_allows_turn():
    ledger = BudgetLedger(_budget())
    ledger.start()
    decision = ledger.can_take_turn()
    assert decision.allowed is True
    assert decision.reason is None


def test_fresh_ledger_not_exceeded():
    ledger = BudgetLedger(_budget())
    ledger.start()
    assert ledger.exceeded() is False


# --- tool call budget exhaustion ---------------------------------------------


def test_tool_calls_denied_at_max():
    ledger = BudgetLedger(_budget(max_tool_calls=3))
    ledger.start()
    for _ in range(3):
        ledger.record_tool_call()
    decision = ledger.can_make_tool_call()
    assert decision.allowed is False
    assert "3/3" in decision.reason


def test_tool_calls_allowed_just_below_max():
    ledger = BudgetLedger(_budget(max_tool_calls=3))
    ledger.start()
    for _ in range(2):
        ledger.record_tool_call()
    decision = ledger.can_make_tool_call()
    assert decision.allowed is True


def test_exceeded_true_at_tool_call_max():
    ledger = BudgetLedger(_budget(max_tool_calls=3))
    ledger.start()
    for _ in range(3):
        ledger.record_tool_call()
    assert ledger.exceeded() is True


def test_exceeded_false_just_below_tool_call_max():
    ledger = BudgetLedger(_budget(max_tool_calls=3))
    ledger.start()
    for _ in range(2):
        ledger.record_tool_call()
    assert ledger.exceeded() is False


def test_tool_call_reason_names_limit():
    ledger = BudgetLedger(_budget(max_tool_calls=5))
    ledger.start()
    for _ in range(5):
        ledger.record_tool_call()
    decision = ledger.can_make_tool_call()
    assert "tool call" in decision.reason
    assert "5/5" in decision.reason


# --- agent turn budget exhaustion --------------------------------------------


def test_turns_denied_at_max():
    ledger = BudgetLedger(_budget(max_agent_turns=4))
    ledger.start()
    for _ in range(4):
        ledger.record_turn()
    decision = ledger.can_take_turn()
    assert decision.allowed is False
    assert "4/4" in decision.reason


def test_turns_allowed_just_below_max():
    ledger = BudgetLedger(_budget(max_agent_turns=4))
    ledger.start()
    for _ in range(3):
        ledger.record_turn()
    decision = ledger.can_take_turn()
    assert decision.allowed is True


def test_exceeded_true_at_turn_max():
    ledger = BudgetLedger(_budget(max_agent_turns=4))
    ledger.start()
    for _ in range(4):
        ledger.record_turn()
    assert ledger.exceeded() is True


def test_turn_reason_names_limit():
    ledger = BudgetLedger(_budget(max_agent_turns=2))
    ledger.start()
    for _ in range(2):
        ledger.record_turn()
    decision = ledger.can_take_turn()
    assert "turn" in decision.reason
    assert "2/2" in decision.reason


# --- token budget exhaustion -------------------------------------------------


def test_tokens_deny_tool_call_at_max():
    ledger = BudgetLedger(_budget(max_tokens_estimate=100))
    ledger.start()
    ledger.record_tokens(100)
    decision = ledger.can_make_tool_call()
    assert decision.allowed is False
    assert "token" in decision.reason


def test_tokens_allow_tool_call_just_below_max():
    ledger = BudgetLedger(_budget(max_tokens_estimate=100))
    ledger.start()
    ledger.record_tokens(99)
    decision = ledger.can_make_tool_call()
    assert decision.allowed is True


def test_record_tool_call_accumulates_tokens():
    ledger = BudgetLedger(_budget(max_tokens_estimate=50))
    ledger.start()
    ledger.record_tool_call(tokens=50)
    decision = ledger.can_make_tool_call()
    assert decision.allowed is False
    assert "token" in decision.reason


def test_tokens_via_both_paths_accumulate():
    ledger = BudgetLedger(_budget(max_tokens_estimate=100))
    ledger.start()
    ledger.record_tool_call(tokens=60)
    ledger.record_tokens(40)
    decision = ledger.can_make_tool_call()
    assert decision.allowed is False


def test_exceeded_true_at_token_max():
    ledger = BudgetLedger(_budget(max_tokens_estimate=100))
    ledger.start()
    ledger.record_tokens(100)
    assert ledger.exceeded() is True


def test_token_reason_names_limit_and_values():
    ledger = BudgetLedger(_budget(max_tokens_estimate=100))
    ledger.start()
    ledger.record_tokens(100)
    decision = ledger.can_make_tool_call()
    assert "100/100" in decision.reason


# --- wall-clock budget -------------------------------------------------------


def test_wall_clock_not_exceeded_at_exact_max():
    clock = FakeClock()
    ledger = BudgetLedger(_budget(max_wall_clock_seconds=120), clock=clock)
    ledger.start()
    clock.advance(120)
    assert ledger.wall_clock_exceeded() is False


def test_wall_clock_exceeded_one_second_over():
    clock = FakeClock()
    ledger = BudgetLedger(_budget(max_wall_clock_seconds=120), clock=clock)
    ledger.start()
    clock.advance(121)
    assert ledger.wall_clock_exceeded() is True


def test_wall_clock_false_before_start():
    clock = FakeClock()
    ledger = BudgetLedger(_budget(max_wall_clock_seconds=120), clock=clock)
    clock.advance(9999)
    assert ledger.wall_clock_exceeded() is False


def test_wall_clock_denies_tool_call_when_exceeded():
    clock = FakeClock()
    ledger = BudgetLedger(_budget(max_wall_clock_seconds=120), clock=clock)
    ledger.start()
    clock.advance(121)
    decision = ledger.can_make_tool_call()
    assert decision.allowed is False
    assert "wall-clock" in decision.reason
    assert "121" in decision.reason


def test_wall_clock_reason_format():
    clock = FakeClock()
    ledger = BudgetLedger(_budget(max_wall_clock_seconds=120), clock=clock)
    ledger.start()
    clock.advance(121)
    decision = ledger.can_make_tool_call()
    assert "121s/120s" in decision.reason


def test_exceeded_true_when_wall_clock_exceeded():
    clock = FakeClock()
    ledger = BudgetLedger(_budget(max_wall_clock_seconds=120), clock=clock)
    ledger.start()
    clock.advance(121)
    assert ledger.exceeded() is True


def test_exceeded_false_at_exact_wall_clock_max():
    clock = FakeClock()
    ledger = BudgetLedger(_budget(max_wall_clock_seconds=120), clock=clock)
    ledger.start()
    clock.advance(120)
    assert ledger.exceeded() is False


# --- default clock is time.monotonic (real, not injected) --------------------


def test_default_clock_is_monotonic():
    ledger = BudgetLedger(_budget())
    ledger.start()
    decision = ledger.can_make_tool_call()
    assert decision.allowed is True


# --- snapshot ----------------------------------------------------------------


def test_snapshot_keys_present():
    ledger = BudgetLedger(_budget())
    ledger.start()
    snap = ledger.snapshot()
    expected_keys = {
        "tool_calls_used",
        "max_tool_calls",
        "agent_turns_used",
        "max_agent_turns",
        "tokens_estimated",
        "max_tokens_estimate",
        "wall_clock_seconds_used",
        "max_wall_clock_seconds",
    }
    assert set(snap.keys()) == expected_keys


def test_snapshot_values_fresh_ledger():
    budget = _budget(
        max_tool_calls=14,
        max_agent_turns=18,
        max_tokens_estimate=24000,
        max_wall_clock_seconds=120,
    )
    clock = FakeClock()
    ledger = BudgetLedger(budget, clock=clock)
    ledger.start()
    snap = ledger.snapshot()
    assert snap["tool_calls_used"] == 0
    assert snap["max_tool_calls"] == 14
    assert snap["agent_turns_used"] == 0
    assert snap["max_agent_turns"] == 18
    assert snap["tokens_estimated"] == 0
    assert snap["max_tokens_estimate"] == 24000
    assert snap["wall_clock_seconds_used"] == 0.0
    assert snap["max_wall_clock_seconds"] == 120


def test_snapshot_values_after_activity():
    budget = _budget(max_tool_calls=14, max_agent_turns=18, max_tokens_estimate=24000)
    clock = FakeClock()
    ledger = BudgetLedger(budget, clock=clock)
    ledger.start()
    ledger.record_tool_call(tokens=500)
    ledger.record_tool_call(tokens=300)
    ledger.record_turn()
    ledger.record_tokens(200)
    clock.advance(45)
    snap = ledger.snapshot()
    assert snap["tool_calls_used"] == 2
    assert snap["agent_turns_used"] == 1
    assert snap["tokens_estimated"] == 1000
    assert snap["wall_clock_seconds_used"] == pytest.approx(45.0)


def test_snapshot_before_start_wall_clock_is_zero():
    ledger = BudgetLedger(_budget())
    snap = ledger.snapshot()
    assert snap["wall_clock_seconds_used"] == 0.0


def test_snapshot_returns_fresh_dict():
    ledger = BudgetLedger(_budget())
    ledger.start()
    snap1 = ledger.snapshot()
    snap2 = ledger.snapshot()
    assert snap1 is not snap2


# --- multiple limit interactions ---------------------------------------------


def test_all_limits_at_boundary_exceeded_true():
    clock = FakeClock()
    budget = _budget(
        max_tool_calls=1,
        max_agent_turns=1,
        max_tokens_estimate=10,
        max_wall_clock_seconds=10,
    )
    ledger = BudgetLedger(budget, clock=clock)
    ledger.start()
    ledger.record_tool_call(tokens=10)
    ledger.record_turn()
    clock.advance(11)
    assert ledger.exceeded() is True
    assert ledger.can_make_tool_call().allowed is False
    assert ledger.can_take_turn().allowed is False
