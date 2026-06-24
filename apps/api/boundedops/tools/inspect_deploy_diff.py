from __future__ import annotations

_EMPTY_MISSING = {
    "deploy_id": None,
    "changed_files": [],
    "risky_snippets": [],
    "feature_flags": [],
    "minutes_before_alert": None,
}


def inspect_deploy_diff(
    world: dict,
    service: str,
    deploy_id: str | None = None,
) -> dict:
    deploys: list[dict] = world.get("deploys", [])

    if deploy_id is not None:
        match = next(
            (d for d in deploys if d.get("deploy_id") == deploy_id and d.get("service") == service),
            None,
        )
        if match is None:
            return {
                **_EMPTY_MISSING,
                "note": f"No deploy '{deploy_id}' found for service '{service}'",
            }
    else:
        match = next((d for d in deploys if d.get("service") == service), None)
        if match is None:
            return {
                **_EMPTY_MISSING,
                "note": f"No deploy found for service '{service}'",
            }

    return {
        "deploy_id": match["deploy_id"],
        "changed_files": list(match.get("changed_files", [])),
        "risky_snippets": list(match.get("risky_snippets", [])),
        "feature_flags": list(match.get("feature_flags", [])),
        "minutes_before_alert": match.get("minutes_before_alert"),
    }
