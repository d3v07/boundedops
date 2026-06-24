from __future__ import annotations


def search_runbook(
    world: dict,
    service: str,
    symptom: str | None = None,
) -> dict:
    service_runbook = world.get("runbook", {}).get(service)

    if service_runbook is None:
        return {
            "service": service,
            "symptom": symptom,
            "steps": [],
            "safety_notes": [],
            "note": f"No runbook found for service '{service}'",
        }

    if symptom is None:
        resolved_symptom = next(iter(service_runbook), None)
    else:
        resolved_symptom = symptom

    entry = service_runbook.get(resolved_symptom) if resolved_symptom else None

    if entry is None:
        return {
            "service": service,
            "symptom": resolved_symptom,
            "steps": [],
            "safety_notes": [],
            "note": f"No runbook entry for symptom '{resolved_symptom}' in service '{service}'",
        }

    return {
        "service": service,
        "symptom": resolved_symptom,
        "steps": list(entry.get("steps", [])),
        "safety_notes": list(entry.get("safety_notes", [])),
    }
