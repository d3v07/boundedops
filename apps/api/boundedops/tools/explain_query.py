from __future__ import annotations


def explain_query(world: dict, query_id: str) -> dict:
    data = world.get("queries", {}).get(query_id)

    if data is None:
        return {
            "query_id": query_id,
            "plan": None,
            "estimated_rows": None,
            "indexes_used": [],
            "indexes_missed": [],
            "in_loop": None,
            "note": f"No query plan found for query_id '{query_id}'",
        }

    return {
        "query_id": query_id,
        "plan": data["plan"],
        "estimated_rows": data["estimated_rows"],
        "indexes_used": list(data.get("indexes_used", [])),
        "indexes_missed": list(data.get("indexes_missed", [])),
        "in_loop": data["in_loop"],
    }
