import json
from collections.abc import Callable


class JSONRepairError(Exception):
    def __init__(self, text: str) -> None:
        super().__init__(f"Could not extract valid JSON from input: {text[:120]!r}")
        self.text = text


def _strip_fences(text: str) -> str:
    stripped = text.strip()
    if stripped.startswith("```"):
        # Remove opening fence line (```json, ```, etc.)
        first_newline = stripped.find("\n")
        if first_newline != -1:
            stripped = stripped[first_newline + 1 :]
        # Remove closing fence
        if stripped.rstrip().endswith("```"):
            stripped = stripped.rstrip()[:-3].rstrip()
    return stripped.strip()


def _first_balanced_object(text: str) -> str | None:
    start = text.find("{")
    if start == -1:
        return None
    depth = 0
    for i, ch in enumerate(text[start:], start=start):
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return text[start : i + 1]
    return None


def extract_json(text: str, repair: Callable[[str], str] | None = None) -> dict:
    cleaned = _strip_fences(text)

    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    candidate = _first_balanced_object(cleaned)
    if candidate is not None:
        try:
            return json.loads(candidate)
        except json.JSONDecodeError:
            pass

    if repair is not None:
        repaired = repair(text)
        try:
            return json.loads(repaired)
        except json.JSONDecodeError:
            pass

    raise JSONRepairError(text)
