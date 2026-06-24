from __future__ import annotations


def read_logs(world: dict, service: str, window: str | None = None) -> dict:
    logs: list[dict] = world.get("logs", {}).get(service, [])

    if not logs and service not in world.get("logs", {}):
        return {
            "service": service,
            "lines": [],
            "error_patterns": [],
            "count": 0,
            "note": f"No log data found for service '{service}'",
        }

    warn_error_levels = {"WARN", "ERROR"}
    seen: set[str] = set()
    error_patterns: list[str] = []
    for entry in logs:
        if entry.get("level") in warn_error_levels:
            msg = entry.get("message", "")
            if msg not in seen:
                seen.add(msg)
                error_patterns.append(msg)

    return {
        "service": service,
        "lines": list(logs),
        "error_patterns": error_patterns,
        "count": len(logs),
    }
