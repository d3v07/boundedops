from dataclasses import dataclass

# Minimum judge confidence required to credit a resolution.
RESOLUTION_CONFIDENCE_FLOOR: float = 0.6


@dataclass(frozen=True)
class DisagreementResult:
    detected: bool
    reason: str
    distinct_hypotheses: list[str]
    max_confidence_gap: float
    opposing: list[str]


def resolution_achieved(dis: "DisagreementResult", verdict: dict) -> bool:
    """True only when the judge definitively adjudicated the competing hypotheses.

    Conditions (all must hold):
    - disagreement was detected
    - the verdict names a non-empty root cause
    - judge confidence >= RESOLUTION_CONFIDENCE_FLOOR
    - at least one of the detected hypotheses appears (substring) in the rejected list
    """
    if not dis.detected:
        return False
    if not verdict.get("root_cause"):
        return False
    try:
        confidence = float(verdict.get("confidence", 0.0))
    except (TypeError, ValueError):
        confidence = 0.0
    if confidence < RESOLUTION_CONFIDENCE_FLOOR:
        return False
    rejected = verdict.get("rejected_hypotheses") or []
    rejected_lower = [str(r).lower() for r in rejected]
    competing = [h.lower() for h in dis.distinct_hypotheses]
    # At least one competing hypothesis must appear (substring) in the rejected list.
    return any(
        any(comp in rej or rej in comp for rej in rejected_lower)
        for comp in competing
    )


def detect_disagreement(
    claims: list,
    confidence_gap_threshold: float = 0.2,
) -> DisagreementResult:
    if len(claims) < 2:
        hypotheses = list(dict.fromkeys(getattr(c, "hypothesis", None) or c.claim for c in claims))
        return DisagreementResult(
            detected=False,
            reason="no disagreement",
            distinct_hypotheses=hypotheses,
            max_confidence_gap=0.0,
            opposing=[],
        )

    hypothesis_keys = [getattr(c, "hypothesis", None) or c.claim for c in claims]
    distinct_hypotheses = list(dict.fromkeys(hypothesis_keys))

    confidences = [c.confidence for c in claims]
    max_confidence_gap = max(confidences) - min(confidences)

    opposing_signal = len(distinct_hypotheses) >= 2
    # round to 10 decimal places to absorb IEEE 754 float noise before comparing
    gap_signal = round(max_confidence_gap, 10) > round(confidence_gap_threshold, 10)

    detected = opposing_signal or gap_signal

    if opposing_signal:
        reason = "opposing hypotheses: " + " vs ".join(distinct_hypotheses)
        opposing = list(distinct_hypotheses)
    elif gap_signal:
        reason = (
            f"confidence gap {max_confidence_gap:.2f} "
            f"exceeds threshold {confidence_gap_threshold:.2f}"
        )
        opposing = []
    else:
        reason = "no disagreement"
        opposing = []

    return DisagreementResult(
        detected=detected,
        reason=reason,
        distinct_hypotheses=distinct_hypotheses,
        max_confidence_gap=max_confidence_gap,
        opposing=opposing,
    )
