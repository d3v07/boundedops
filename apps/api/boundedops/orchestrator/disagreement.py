from dataclasses import dataclass


@dataclass(frozen=True)
class DisagreementResult:
    detected: bool
    reason: str
    distinct_hypotheses: list[str]
    max_confidence_gap: float
    opposing: list[str]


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
