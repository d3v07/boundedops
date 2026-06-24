"""Tests for the human-approval workflow and related run-list/404 fixes."""

from fastapi.testclient import TestClient

import boundedops.api.routes_runs as routes_runs
from boundedops.qwen.client import FakeQwenClient
from boundedops.tests.test_society import society_script
from main import app


def _make_run(client: TestClient, monkeypatch) -> str:
    monkeypatch.setattr(routes_runs, "build_client", lambda: FakeQwenClient(society_script()))
    resp = client.post("/api/runs", json={"incident_id": "inc_checkout_001", "mode": "society"})
    assert resp.status_code == 200
    return resp.json()["run_id"]


# ---------------------------------------------------------------------------
# POST /runs/{run_id}/approval
# ---------------------------------------------------------------------------

def test_post_approval_approved(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)
        resp = client.post(
            f"/api/runs/{run_id}/approval",
            json={"decision": "approved", "reason": "Looks good"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["decision"] == "approved"
        assert body["reason"] == "Looks good"
        assert body["created_at"] is not None


def test_post_approval_rejected_no_reason(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)
        resp = client.post(
            f"/api/runs/{run_id}/approval",
            json={"decision": "rejected"},
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["decision"] == "rejected"
        assert body["reason"] is None


def test_post_approval_invalid_decision_returns_400(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)
        resp = client.post(
            f"/api/runs/{run_id}/approval",
            json={"decision": "maybe"},
        )
        assert resp.status_code == 400


def test_post_approval_unknown_run_returns_404() -> None:
    with TestClient(app) as client:
        resp = client.post(
            "/api/runs/no_such_run/approval",
            json={"decision": "approved"},
        )
        assert resp.status_code == 404


# ---------------------------------------------------------------------------
# GET /runs/{run_id} — approval field
# ---------------------------------------------------------------------------

def test_get_run_approval_null_before_any_approval(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)
        run = client.get(f"/api/runs/{run_id}").json()
        assert run["approval"] is None


def test_get_run_reflects_latest_approval(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)
        # First approval
        client.post(f"/api/runs/{run_id}/approval", json={"decision": "rejected", "reason": "wait"})
        # Second (latest) approval supersedes
        client.post(f"/api/runs/{run_id}/approval", json={"decision": "approved", "reason": "ok"})
        run = client.get(f"/api/runs/{run_id}").json()
        assert run["approval"]["decision"] == "approved"
        assert run["approval"]["reason"] == "ok"


# ---------------------------------------------------------------------------
# GET /runs — list endpoint
# ---------------------------------------------------------------------------

def test_get_runs_returns_list(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)
        resp = client.get("/api/runs")
        assert resp.status_code == 200
        runs = resp.json()
        assert isinstance(runs, list)
        ids = [r["id"] for r in runs]
        assert run_id in ids


def test_get_runs_list_shape(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)
        resp = client.get("/api/runs")
        run = next(r for r in resp.json() if r["id"] == run_id)
        assert set(run.keys()) == {"id", "incident_id", "mode", "status", "completed_at"}
        assert run["mode"] == "society"


# ---------------------------------------------------------------------------
# GET /runs/{run_id}/events — 404 on unknown run
# ---------------------------------------------------------------------------

def test_get_events_unknown_run_returns_404() -> None:
    with TestClient(app) as client:
        resp = client.get("/api/runs/no_such_run/events")
        assert resp.status_code == 404


def test_get_events_known_run_returns_list(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)
        resp = client.get(f"/api/runs/{run_id}/events")
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)


# ---------------------------------------------------------------------------
# GET /runs/{run_id}/evidence — 404 on unknown run
# ---------------------------------------------------------------------------

def test_get_evidence_unknown_run_returns_404() -> None:
    with TestClient(app) as client:
        resp = client.get("/api/runs/no_such_run/evidence")
        assert resp.status_code == 404


def test_get_evidence_known_run_returns_list(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)
        resp = client.get(f"/api/runs/{run_id}/evidence")
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)


# ---------------------------------------------------------------------------
# POST /runs/{run_id}/rollout — staged sandbox → production
# ---------------------------------------------------------------------------

def test_rollout_blocked_before_approval(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)  # society verdict requires approval
        resp = client.post(f"/api/runs/{run_id}/rollout", json={"stage": "sandbox"})
        assert resp.status_code == 409


def test_rollout_sandbox_then_production(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)
        client.post(f"/api/runs/{run_id}/approval", json={"decision": "approved"})

        # production before sandbox is blocked
        assert client.post(f"/api/runs/{run_id}/rollout", json={"stage": "production"}).status_code == 409

        sb = client.post(f"/api/runs/{run_id}/rollout", json={"stage": "sandbox"})
        assert sb.status_code == 200
        assert sb.json()["stage"] == "sandbox"
        assert sb.json()["status"] == "passed"

        prod = client.post(f"/api/runs/{run_id}/rollout", json={"stage": "production"})
        assert prod.status_code == 200

        run = client.get(f"/api/runs/{run_id}").json()
        assert [r["stage"] for r in run["rollout"]] == ["sandbox", "production"]


def test_rollout_invalid_stage_400(monkeypatch) -> None:
    with TestClient(app) as client:
        run_id = _make_run(client, monkeypatch)
        assert client.post(f"/api/runs/{run_id}/rollout", json={"stage": "nope"}).status_code == 400


def test_rollout_unknown_run_404() -> None:
    with TestClient(app) as client:
        resp = client.post("/api/runs/no_such_run/rollout", json={"stage": "sandbox"})
        assert resp.status_code == 404
