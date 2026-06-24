from __future__ import annotations


def draft_status_update(
    world: dict,
    incident_state: dict | str | None = None,
    **kwargs: object,
) -> dict:
    symptoms: list[str] = world.get("symptoms", [])
    symptom_text = "; ".join(symptoms) if symptoms else "unknown impact"

    state_context = _format_state(incident_state)

    lines = [
        "[INCIDENT UPDATE]",
        f"Observed: {symptom_text}.",
    ]

    if state_context:
        lines.append(f"Status: {state_context}.")

    lines.append("Investigation is ongoing. Further updates to follow.")

    return {"draft": " ".join(lines)}


def _format_state(incident_state: dict | str | None) -> str:
    if incident_state is None:
        return ""
    if isinstance(incident_state, str):
        return incident_state
    parts = [f"{k}={v}" for k, v in incident_state.items()]
    return ", ".join(parts)
