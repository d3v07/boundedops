from fastapi.testclient import TestClient

import boundedops.api.routes_runs as routes_runs
from boundedops.qwen.client import FakeQwenClient
from boundedops.tests.test_society import society_script
from main import app


def test_create_society_run_end_to_end(monkeypatch) -> None:
    monkeypatch.setattr(routes_runs, "build_client", lambda: FakeQwenClient(society_script()))
    with TestClient(app) as client:
        resp = client.post("/api/runs", json={"incident_id": "inc_checkout_001", "mode": "society"})
        assert resp.status_code == 200
        run_id = resp.json()["run_id"]

        run = client.get(f"/api/runs/{run_id}").json()
        assert run["status"] == "completed"
        assert run["final_verdict"]["requires_human_approval"] is True

        events = client.get(f"/api/runs/{run_id}/events").json()
        types = [e["event_type"] for e in events]
        assert "disagreement" in types
        assert "verdict" in types

        contract = client.get(f"/api/runs/{run_id}/contract").json()
        assert contract["contract_json"]["incident_id"] == "inc_checkout_001"
        assert "execute_rollback" in contract["contract_json"]["blocked_tools"]

        evidence = client.get(f"/api/runs/{run_id}/evidence").json()
        assert len(evidence) >= 3

        verdict = client.get(f"/api/runs/{run_id}/verdict").json()
        rc = verdict["root_cause"].lower()
        assert "query" in rc or "n+1" in rc


def test_create_run_unknown_incident_returns_404() -> None:
    with TestClient(app) as client:
        resp = client.post("/api/runs", json={"incident_id": "nope", "mode": "society"})
        assert resp.status_code == 404


def test_create_run_invalid_mode_returns_400() -> None:
    with TestClient(app) as client:
        resp = client.post("/api/runs", json={"incident_id": "inc_checkout_001", "mode": "bogus"})
        assert resp.status_code == 400
