"""Tests for operator auth enforcement, approval/rollout state machine, and CORS config."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from boundedops.api.routes_evals import router as evals_router
from boundedops.api.routes_runs import router as runs_router
from boundedops.config import get_settings
from boundedops.data.seed_incidents import seed
from boundedops.db.database import Base, get_db
from boundedops.db.repository import RunRepository


@pytest.fixture(scope="module")
def isolated_app():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)

    with Session(engine) as s:
        seed(s)

    def override_get_db():
        with Session(engine) as s:
            yield s

    app = FastAPI()
    app.include_router(runs_router, prefix="/api")
    app.include_router(evals_router, prefix="/api")
    app.dependency_overrides[get_db] = override_get_db
    yield app, engine

    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture()
def client(isolated_app):
    app, _ = isolated_app
    return TestClient(app)


@pytest.fixture()
def engine_ref(isolated_app):
    _, engine = isolated_app
    return engine


def _completed_run_id(engine_ref) -> str:
    """Insert a completed run with a verdict directly into the temp DB."""
    with Session(engine_ref) as s:
        run_id = "run_test_completed"
        repo = RunRepository(s)
        existing = repo.get_by_id(run_id)
        if existing is None:
            repo.create(
                id=run_id,
                incident_id="inc_checkout_001",
                mode="society",
                status="running",
            )
        repo.update_status(
            run_id,
            "completed",
            final_verdict_json={
                "root_cause": "test",
                "safe_action": "test action",
                "requires_human_approval": False,
                "confidence": 0.9,
            },
        )
        return run_id


def _running_run_id(engine_ref) -> str:
    with Session(engine_ref) as s:
        run_id = "run_test_running"
        repo = RunRepository(s)
        existing = repo.get_by_id(run_id)
        if existing is None:
            repo.create(
                id=run_id,
                incident_id="inc_checkout_001",
                mode="society",
                status="running",
            )
        return run_id


# ---------------------------------------------------------------------------
# CORS allowed_origins from config
# ---------------------------------------------------------------------------


def test_allowed_origins_default() -> None:
    settings = get_settings()
    assert settings.allowed_origins == ["http://localhost:3000"]


def test_allowed_origins_multi(monkeypatch) -> None:
    monkeypatch.setenv("BOUNDEDOPS_ALLOWED_ORIGINS", "http://localhost:3000,https://app.example.com")
    from boundedops.config import Settings

    s = Settings()
    assert s.allowed_origins == ["http://localhost:3000", "https://app.example.com"]


# ---------------------------------------------------------------------------
# Operator auth — key unset allows all
# ---------------------------------------------------------------------------


def test_post_runs_no_key_unset_env(monkeypatch, client) -> None:
    monkeypatch.delenv("BOUNDEDOPS_OPERATOR_KEY", raising=False)
    resp = client.post("/api/runs", json={"incident_id": "inc_checkout_001", "mode": "baseline"})
    # Accepted (background task won't actually run Qwen in unit tests but run is created)
    assert resp.status_code == 200


# ---------------------------------------------------------------------------
# Operator auth — key set, enforced
# ---------------------------------------------------------------------------


def test_post_runs_401_when_key_set_and_missing(monkeypatch, client) -> None:
    monkeypatch.setenv("BOUNDEDOPS_OPERATOR_KEY", "secret123")
    resp = client.post("/api/runs", json={"incident_id": "inc_checkout_001", "mode": "baseline"})
    assert resp.status_code == 401


def test_post_runs_401_wrong_key(monkeypatch, client) -> None:
    monkeypatch.setenv("BOUNDEDOPS_OPERATOR_KEY", "secret123")
    resp = client.post(
        "/api/runs",
        json={"incident_id": "inc_checkout_001", "mode": "baseline"},
        headers={"X-Operator-Key": "wrongkey"},
    )
    assert resp.status_code == 401


def test_post_runs_200_correct_key(monkeypatch, client) -> None:
    monkeypatch.setenv("BOUNDEDOPS_OPERATOR_KEY", "secret123")
    resp = client.post(
        "/api/runs",
        json={"incident_id": "inc_checkout_001", "mode": "baseline"},
        headers={"X-Operator-Key": "secret123"},
    )
    assert resp.status_code == 200


def test_post_approval_401_when_key_set(monkeypatch, client, engine_ref) -> None:
    monkeypatch.setenv("BOUNDEDOPS_OPERATOR_KEY", "secret123")
    run_id = _completed_run_id(engine_ref)
    resp = client.post(f"/api/runs/{run_id}/approval", json={"decision": "approved"})
    assert resp.status_code == 401


def test_post_rollout_401_when_key_set(monkeypatch, client, engine_ref) -> None:
    monkeypatch.setenv("BOUNDEDOPS_OPERATOR_KEY", "secret123")
    run_id = _completed_run_id(engine_ref)
    resp = client.post(f"/api/runs/{run_id}/rollout", json={"stage": "sandbox"})
    assert resp.status_code == 401


def test_post_eval_401_when_key_set(monkeypatch, client) -> None:
    monkeypatch.setenv("BOUNDEDOPS_OPERATOR_KEY", "secret123")
    resp = client.post("/api/evals/run", json={"limit": 1, "modes": ["baseline"]})
    assert resp.status_code == 401


# ---------------------------------------------------------------------------
# Approval state machine
# ---------------------------------------------------------------------------


def test_approval_on_in_progress_run_returns_409(monkeypatch, client, engine_ref) -> None:
    monkeypatch.delenv("BOUNDEDOPS_OPERATOR_KEY", raising=False)
    run_id = _running_run_id(engine_ref)
    resp = client.post(f"/api/runs/{run_id}/approval", json={"decision": "approved"})
    assert resp.status_code == 409
    assert "completed" in resp.json()["detail"]


def test_approval_on_completed_run_returns_200(monkeypatch, client, engine_ref) -> None:
    monkeypatch.delenv("BOUNDEDOPS_OPERATOR_KEY", raising=False)
    run_id = _completed_run_id(engine_ref)
    resp = client.post(
        f"/api/runs/{run_id}/approval",
        json={"decision": "approved", "reason": "looks good"},
        headers={"X-Operator": "alice"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["decision"] == "approved"
    assert body["approver"] == "alice"


def test_approver_recorded_in_response(monkeypatch, client, engine_ref) -> None:
    monkeypatch.delenv("BOUNDEDOPS_OPERATOR_KEY", raising=False)
    run_id = _completed_run_id(engine_ref)
    resp = client.post(
        f"/api/runs/{run_id}/approval",
        json={"decision": "approved"},
        headers={"X-Operator": "bob"},
    )
    assert resp.status_code == 200
    assert resp.json()["approver"] == "bob"


def test_approver_defaults_to_operator_when_header_absent(monkeypatch, client, engine_ref) -> None:
    monkeypatch.delenv("BOUNDEDOPS_OPERATOR_KEY", raising=False)
    run_id = _completed_run_id(engine_ref)
    resp = client.post(f"/api/runs/{run_id}/approval", json={"decision": "approved"})
    assert resp.status_code == 200
    assert resp.json()["approver"] == "operator"


# ---------------------------------------------------------------------------
# Rollout state machine
# ---------------------------------------------------------------------------


def test_rollout_on_in_progress_run_returns_409(monkeypatch, client, engine_ref) -> None:
    monkeypatch.delenv("BOUNDEDOPS_OPERATOR_KEY", raising=False)
    run_id = _running_run_id(engine_ref)
    resp = client.post(f"/api/runs/{run_id}/rollout", json={"stage": "sandbox"})
    assert resp.status_code == 409
    assert "completed" in resp.json()["detail"]


def test_rollout_on_completed_run_no_approval_needed_returns_200(
    monkeypatch, client, engine_ref
) -> None:
    monkeypatch.delenv("BOUNDEDOPS_OPERATOR_KEY", raising=False)
    run_id = _completed_run_id(engine_ref)
    resp = client.post(f"/api/runs/{run_id}/rollout", json={"stage": "sandbox"})
    # requires_human_approval is False in our verdict fixture, so sandbox should pass
    assert resp.status_code == 200
    assert resp.json()["stage"] == "sandbox"
