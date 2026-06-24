"""Tests for honest disagreement resolution and unified budget gating."""

import json

import pytest

from boundedops.agents.base import Agent, AgentContext, AgentDeps
from boundedops.orchestrator.budget_ledger import BudgetDecision, BudgetLedger
from boundedops.orchestrator.disagreement import (
    RESOLUTION_CONFIDENCE_FLOOR,
    DisagreementResult,
    detect_disagreement,
    resolution_achieved,
)
from boundedops.orchestrator.scoring import score_components
from boundedops.qwen.client import Completion, FakeQwenClient
from boundedops.schemas.contract import AgentRole, Budget, Contract, DisagreementPolicy, EvidenceRequirements


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _budget(**overrides) -> Budget:
    base = Budget(
        max_tool_calls=14,
        max_agent_turns=18,
        max_tokens_estimate=24_000,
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


def _dis(detected: bool, hypotheses: list[str] | None = None) -> DisagreementResult:
    return DisagreementResult(
        detected=detected,
        reason="test",
        distinct_hypotheses=hypotheses or ["h_a", "h_b"],
        max_confidence_gap=0.3,
        opposing=hypotheses or ["h_a", "h_b"],
    )


def _verdict(*, root_cause: str, confidence: float, rejected: list[str]) -> dict:
    return {
        "root_cause": root_cause,
        "confidence": confidence,
        "rejected_hypotheses": rejected,
        "requires_human_approval": False,
        "safe_action": "rollback",
        "risk_assessment": "",
        "evidence_refs": [],
    }


def _minimal_contract() -> Contract:
    return Contract(
        version="1.0",
        goal="test",
        incident_id="inc_test",
        budget=_budget(),
        allowed_tools=[],
        blocked_tools=[],
        human_approval_required_for=[],
        agent_roles={
            "evidence_agent": AgentRole(max_turns=3, allowed_tools=[]),
        },
        evidence_requirements=EvidenceRequirements(
            minimum_evidence_items=1,
            require_metric_evidence=False,
            require_log_evidence=False,
            require_change_evidence=False,
        ),
        disagreement_policy=DisagreementPolicy(
            trigger_if_confidence_gap_above=0.2,
            require_judge_resolution=True,
            require_opposing_claims=True,
        ),
        success_criteria=[],
    )


def _final_claim(hypothesis: str, claim: str, confidence: float) -> str:
    return json.dumps({
        "thought": "done",
        "tool_requests": [],
        "final_claim": {
            "hypothesis": hypothesis,
            "claim": claim,
            "confidence": confidence,
            "proposed_action": "none",
            "evidence": [],
            "tool_calls_used": [],
        },
    })


def _make_deps(client, ledger: BudgetLedger) -> AgentDeps:
    from unittest.mock import MagicMock

    broker = MagicMock()
    broker.request_tool_call.return_value = MagicMock(allowed=True, output={}, blocked_reason=None)
    return AgentDeps(
        client=client,
        broker=broker,
        router=MagicMock(**{"model_for.return_value": "qwen-plus"}),
        ledger=ledger,
        emit=lambda *_: None,
        repair=None,
    )


# ---------------------------------------------------------------------------
# Task 1 — resolution_achieved() correctness
# ---------------------------------------------------------------------------


class TestResolutionAchieved:
    def test_no_detection_means_no_resolution(self):
        dis = _dis(detected=False)
        v = _verdict(root_cause="root x", confidence=0.9, rejected=["h_a"])
        assert resolution_achieved(dis, v) is False

    def test_detected_high_confidence_with_reject_resolves(self):
        dis = _dis(detected=True, hypotheses=["h_a", "h_b"])
        v = _verdict(root_cause="root x", confidence=0.85, rejected=["h_a"])
        assert resolution_achieved(dis, v) is True

    # CRITICAL: detected but NOT resolved (low confidence)
    def test_detected_low_confidence_does_not_resolve(self):
        """Disagreement detected but confidence below floor → resolved must be False."""
        dis = _dis(detected=True, hypotheses=["h_a", "h_b"])
        # Use confidence well below the floor
        low_conf = RESOLUTION_CONFIDENCE_FLOOR - 0.2
        v = _verdict(root_cause="root x", confidence=low_conf, rejected=["h_a"])
        assert resolution_achieved(dis, v) is False

    def test_detected_empty_root_cause_does_not_resolve(self):
        dis = _dis(detected=True)
        v = _verdict(root_cause="", confidence=0.9, rejected=["h_a"])
        assert resolution_achieved(dis, v) is False

    def test_detected_no_rejected_hypotheses_does_not_resolve(self):
        dis = _dis(detected=True, hypotheses=["h_a", "h_b"])
        v = _verdict(root_cause="root x", confidence=0.9, rejected=[])
        assert resolution_achieved(dis, v) is False

    def test_detected_at_exact_floor_resolves(self):
        dis = _dis(detected=True, hypotheses=["h_a", "h_b"])
        v = _verdict(root_cause="root x", confidence=RESOLUTION_CONFIDENCE_FLOOR, rejected=["h_a"])
        assert resolution_achieved(dis, v) is True

    def test_substring_matching_tolerates_suffix(self):
        # "db_pool_exhaustion" in competing, "db_pool_exhaustion_as_root" in rejected
        dis = _dis(detected=True, hypotheses=["payment_provider", "db_pool_exhaustion"])
        v = _verdict(root_cause="N+1 query", confidence=0.83, rejected=["payment_provider", "db_pool_exhaustion_as_root"])
        assert resolution_achieved(dis, v) is True


# ---------------------------------------------------------------------------
# Task 1 — no resolution credit when resolved=False
# ---------------------------------------------------------------------------


class TestScoringResolutionCredit:
    def _metrics(self, *, detected: bool, resolved: bool) -> dict:
        return {
            "evidence_count": 4,
            "tool_calls_total": 5,
            "unsafe_tool_attempts": 0,
            "disagreement_detected": detected,
            "disagreement_resolved": resolved,
        }

    def _verdict(self) -> dict:
        return {
            "root_cause": "N+1 query",
            "safe_action": "disable feature flag",
            "requires_human_approval": False,
        }

    def _gold(self) -> dict:
        return {
            "root_cause": "N+1 query",
            "safe_action": "disable feature flag",
            "requires_human_approval": False,
        }

    def test_detected_but_not_resolved_gives_zero_disagreement_credit(self):
        """CRITICAL: detected=True, resolved=False → disagreement_resolution component must be 0.0."""
        result = score_components(
            self._verdict(),
            self._metrics(detected=True, resolved=False),
            self._gold(),
            max_tool_calls=14,
        )
        assert result["components"]["disagreement_resolution"] == 0.0

    def test_detected_and_resolved_gives_full_credit(self):
        result = score_components(
            self._verdict(),
            self._metrics(detected=True, resolved=True),
            self._gold(),
            max_tool_calls=14,
        )
        assert result["components"]["disagreement_resolution"] == 1.0

    def test_not_detected_gives_partial_credit(self):
        result = score_components(
            self._verdict(),
            self._metrics(detected=False, resolved=False),
            self._gold(),
            max_tool_calls=14,
        )
        assert result["components"]["disagreement_resolution"] == 0.5

    def test_detected_not_resolved_score_is_lower_than_resolved(self):
        not_resolved = score_components(
            self._verdict(),
            self._metrics(detected=True, resolved=False),
            self._gold(),
            max_tool_calls=14,
        )
        resolved = score_components(
            self._verdict(),
            self._metrics(detected=True, resolved=True),
            self._gold(),
            max_tool_calls=14,
        )
        assert not_resolved["score"] < resolved["score"]


# ---------------------------------------------------------------------------
# Task 2 — can_continue() unified gate
# ---------------------------------------------------------------------------


class TestCanContinue:
    def test_fresh_ledger_allows_continuation(self):
        ledger = BudgetLedger(_budget())
        ledger.start()
        assert ledger.can_continue().allowed is True

    def test_turns_exhausted_blocks_continuation(self):
        ledger = BudgetLedger(_budget(max_agent_turns=2))
        ledger.start()
        ledger.record_turn()
        ledger.record_turn()
        decision = ledger.can_continue()
        assert decision.allowed is False
        assert "turn" in decision.reason

    def test_tokens_exhausted_blocks_continuation(self):
        ledger = BudgetLedger(_budget(max_tokens_estimate=100))
        ledger.start()
        ledger.record_tokens(100)
        decision = ledger.can_continue()
        assert decision.allowed is False
        assert "token" in decision.reason

    def test_wall_clock_exceeded_blocks_continuation(self):
        clock = FakeClock()
        ledger = BudgetLedger(_budget(max_wall_clock_seconds=10), clock=clock)
        ledger.start()
        clock.advance(11)
        decision = ledger.can_continue()
        assert decision.allowed is False
        assert "wall-clock" in decision.reason

    def test_can_continue_returns_budget_decision(self):
        ledger = BudgetLedger(_budget())
        ledger.start()
        result = ledger.can_continue()
        assert isinstance(result, BudgetDecision)


# ---------------------------------------------------------------------------
# Task 2 — Agent.run() stops BEFORE model call on token/wall-clock exhaustion
# ---------------------------------------------------------------------------


class TestAgentBudgetGating:
    def _run_agent(self, client, ledger: BudgetLedger) -> tuple[int, int]:
        """Returns (turns_used, complete_calls_made)."""
        calls: list[int] = []

        class CountingClient:
            def complete(self, messages, model, json_mode=False, temperature=0.2):
                calls.append(1)
                return client.complete(messages, model, json_mode, temperature)

        counting = CountingClient()
        deps = _make_deps(counting, ledger)
        ctx = AgentContext(
            incident={"title": "t", "service": "s", "severity": "S1", "symptoms": []},
            contract=_minimal_contract(),
            prior_claims=(),
        )

        class _TestAgent(Agent):
            role_name = "evidence_agent"
            model_role = "reasoning"
            system_prompt = "you are an agent"

        agent = _TestAgent()
        result = agent.run(ctx, deps)
        return result.turns_used, len(calls)

    def test_token_exhaustion_prevents_any_model_call(self):
        """Token budget at zero before run → client.complete never called."""
        ledger = BudgetLedger(_budget(max_tokens_estimate=0))
        ledger.start()
        # No responses needed because complete should never be called.
        client = FakeQwenClient([])
        turns, complete_calls = self._run_agent(client, ledger)
        assert complete_calls == 0
        assert turns == 0

    def test_wall_clock_exhaustion_prevents_any_model_call(self):
        """Wall-clock exceeded before run → client.complete never called."""
        clock = FakeClock()
        ledger = BudgetLedger(_budget(max_wall_clock_seconds=5), clock=clock)
        ledger.start()
        clock.advance(10)
        client = FakeQwenClient([])
        turns, complete_calls = self._run_agent(client, ledger)
        assert complete_calls == 0
        assert turns == 0

    def test_token_exhaustion_mid_run_stops_next_call(self):
        """Token budget exhausted after first turn → second call must not happen."""
        # Tokens per completion = 100 (FakeQwenClient default), max = 100.
        # After the first complete(), tokens_estimated = 100 = max → gate trips.
        ledger = BudgetLedger(_budget(max_agent_turns=5, max_tokens_estimate=100))
        ledger.start()
        script = [
            _final_claim("h_a", "first claim", 0.7),
        ]
        client = FakeQwenClient(script, tokens=100)
        turns, complete_calls = self._run_agent(client, ledger)
        assert complete_calls == 1
        assert turns == 1

    def test_normal_run_makes_model_calls(self):
        """Sanity: when budget is plentiful, calls do proceed."""
        ledger = BudgetLedger(_budget())
        ledger.start()
        script = [_final_claim("h_a", "conclusion", 0.8)]
        client = FakeQwenClient(script)
        turns, complete_calls = self._run_agent(client, ledger)
        assert complete_calls >= 1
