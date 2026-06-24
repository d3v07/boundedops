import os

from fastapi import Header, HTTPException


def require_operator(
    x_operator_key: str | None = Header(default=None),
    x_operator: str | None = Header(default=None),
) -> str:
    """Enforce operator key when BOUNDEDOPS_OPERATOR_KEY env is set.

    Returns the operator identity from X-Operator (defaults to "operator").
    Reads the env var at call time so tests can toggle it via monkeypatch.
    """
    required_key = os.environ.get("BOUNDEDOPS_OPERATOR_KEY")
    if required_key and x_operator_key != required_key:
        raise HTTPException(status_code=401, detail="missing or invalid X-Operator-Key")
    return x_operator or "operator"
