from __future__ import annotations


def query_metrics(
    world: dict,
    metric: str,
    service: str,
    window: str | None = None,
) -> dict:
    service_metrics = world.get("metrics", {}).get(service)
    if service_metrics is None:
        return {
            "service": service,
            "metric": metric,
            "before": None,
            "after": None,
            "delta_pct": None,
            "anomaly": None,
            "series": [],
            "summary": "",
            "note": f"No metrics found for service '{service}'",
        }

    data = service_metrics.get(metric)
    if data is None:
        return {
            "service": service,
            "metric": metric,
            "before": None,
            "after": None,
            "delta_pct": None,
            "anomaly": None,
            "series": [],
            "summary": "",
            "note": f"No metric '{metric}' found for service '{service}'",
        }

    before: float = data["before"]
    after: float = data["after"]
    delta_pct: float | None = round((after - before) / before * 100, 2) if before != 0.0 else None

    anomaly_tag = "ANOMALY" if data["anomaly"] else "normal"
    summary = (
        f"{metric} moved from {before} to {after} ({delta_pct:+.2f}%) [{anomaly_tag}]"
        if delta_pct is not None
        else f"{metric} moved from {before} to {after} [{anomaly_tag}]"
    )

    return {
        "service": service,
        "metric": metric,
        "before": before,
        "after": after,
        "delta_pct": delta_pct,
        "anomaly": data["anomaly"],
        "series": list(data["series"]),
        "summary": summary,
    }
