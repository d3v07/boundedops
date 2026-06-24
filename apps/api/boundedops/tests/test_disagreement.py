import types

import pytest

from boundedops.orchestrator.disagreement import DisagreementResult, detect_disagreement


def _claim(
    agent_name: str, role: str, claim: str, confidence: float, hypothesis: str | None = None
):
    kwargs = {"agent_name": agent_name, "role": role, "claim": claim, "confidence": confidence}
    if hypothesis is not None:
        kwargs["hypothesis"] = hypothesis
    return types.SimpleNamespace(**kwargs)


# --- three distinct hypotheses -----------------------------------------------


def test_three_distinct_hypotheses_detected():
    claims = [
        _claim("agent_a", "analyst", "payment gateway down", 0.9, "payment_provider"),
        _claim("agent_b", "analyst", "pool exhausted", 0.7, "db_pool_exhaustion"),
        _claim("agent_c", "analyst", "ORM loops", 0.5, "n_plus_one_query"),
    ]
    result = detect_disagreement(claims)

    assert result.detected is True
    assert result.distinct_hypotheses == [
        "payment_provider",
        "db_pool_exhaustion",
        "n_plus_one_query",
    ]
    assert len(result.opposing) == 3
    assert "payment_provider" in result.opposing
    assert "db_pool_exhaustion" in result.opposing
    assert "n_plus_one_query" in result.opposing
    assert "opposing hypotheses" in result.reason
    assert "payment_provider" in result.reason
    assert "db_pool_exhaustion" in result.reason
    assert "n_plus_one_query" in result.reason


def test_three_distinct_hypotheses_gap():
    claims = [
        _claim("agent_a", "analyst", "payment gateway down", 0.9, "payment_provider"),
        _claim("agent_b", "analyst", "pool exhausted", 0.7, "db_pool_exhaustion"),
        _claim("agent_c", "analyst", "ORM loops", 0.5, "n_plus_one_query"),
    ]
    result = detect_disagreement(claims)
    assert result.max_confidence_gap == pytest.approx(0.4, abs=1e-9)


# --- same hypothesis, small gap → not detected --------------------------------


def test_same_hypothesis_small_gap_not_detected():
    claims = [
        _claim("agent_a", "analyst", "pool exhausted", 0.75, "db_pool_exhaustion"),
        _claim("agent_b", "analyst", "pool exhausted", 0.70, "db_pool_exhaustion"),
    ]
    result = detect_disagreement(claims)

    assert result.detected is False
    assert result.distinct_hypotheses == ["db_pool_exhaustion"]
    assert result.opposing == []
    assert result.reason == "no disagreement"


# --- same hypothesis, gap 0.30 → detected via gap (corroborating) ------------


def test_same_hypothesis_large_gap_detected_via_gap():
    claims = [
        _claim("agent_a", "analyst", "pool exhausted", 0.9, "db_pool_exhaustion"),
        _claim("agent_b", "analyst", "pool exhausted", 0.6, "db_pool_exhaustion"),
    ]
    result = detect_disagreement(claims, confidence_gap_threshold=0.2)

    assert result.detected is True
    assert result.opposing == []
    assert result.distinct_hypotheses == ["db_pool_exhaustion"]
    assert "confidence gap" in result.reason
    assert "0.30" in result.reason
    assert "0.20" in result.reason
    assert "opposing" not in result.reason
    assert result.max_confidence_gap == pytest.approx(0.30, abs=1e-9)


# --- gap exactly at threshold → not detected (strict >) ----------------------


def test_gap_exactly_at_threshold_not_detected():
    claims = [
        _claim("agent_a", "analyst", "pool exhausted", 0.9, "db_pool_exhaustion"),
        _claim("agent_b", "analyst", "pool exhausted", 0.7, "db_pool_exhaustion"),
    ]
    result = detect_disagreement(claims, confidence_gap_threshold=0.2)

    assert result.detected is False
    assert result.reason == "no disagreement"


# --- single claim → not detected ---------------------------------------------


def test_single_claim_not_detected():
    claims = [_claim("agent_a", "analyst", "pool exhausted", 0.9, "db_pool_exhaustion")]
    result = detect_disagreement(claims)

    assert result.detected is False
    assert result.max_confidence_gap == 0.0
    assert result.distinct_hypotheses == ["db_pool_exhaustion"]
    assert result.opposing == []
    assert result.reason == "no disagreement"


# --- empty list → not detected -----------------------------------------------


def test_empty_claims_not_detected():
    result = detect_disagreement([])

    assert result.detected is False
    assert result.max_confidence_gap == 0.0
    assert result.distinct_hypotheses == []
    assert result.opposing == []
    assert result.reason == "no disagreement"


# --- duck-typing: stand-in WITHOUT hypothesis attribute ----------------------


def test_getattr_fallback_without_hypothesis():
    claims = [
        _claim("agent_a", "analyst", "payment gateway down", 0.9),
        _claim("agent_b", "analyst", "db pool exhausted", 0.6),
    ]
    result = detect_disagreement(claims)

    assert result.detected is True
    assert "payment gateway down" in result.distinct_hypotheses
    assert "db pool exhausted" in result.distinct_hypotheses
    assert len(result.opposing) == 2


# --- duck-typing: stand-in WITH hypothesis attribute -------------------------


def test_getattr_uses_hypothesis_when_present():
    claims = [
        _claim("agent_a", "analyst", "payment gateway down", 0.9, "payment_provider"),
        _claim("agent_b", "analyst", "db pool exhausted", 0.6, "db_pool_exhaustion"),
    ]
    result = detect_disagreement(claims)

    assert "payment_provider" in result.distinct_hypotheses
    assert "db_pool_exhaustion" in result.distinct_hypotheses
    assert "payment gateway down" not in result.distinct_hypotheses
    assert "db pool exhausted" not in result.distinct_hypotheses


# --- result is immutable (frozen dataclass) ----------------------------------


def test_result_is_frozen():
    result = detect_disagreement([])
    with pytest.raises((AttributeError, TypeError)):
        result.detected = True


# --- DisagreementResult is a dataclass with correct fields -------------------


def test_result_fields():
    result = DisagreementResult(
        detected=False,
        reason="no disagreement",
        distinct_hypotheses=[],
        max_confidence_gap=0.0,
        opposing=[],
    )
    assert result.detected is False
    assert result.reason == "no disagreement"
    assert result.distinct_hypotheses == []
    assert result.max_confidence_gap == 0.0
    assert result.opposing == []
