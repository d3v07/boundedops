import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from boundedops.api.routes_incidents import router
from boundedops.data.seed_incidents import seed
from boundedops.db.database import Base, get_db


@pytest.fixture(scope="module")
def test_app():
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
    app.include_router(router)
    app.dependency_overrides[get_db] = override_get_db
    yield app

    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture(scope="module")
def client(test_app) -> TestClient:
    return TestClient(test_app)


# ---------------------------------------------------------------------------
# GET /incidents
# ---------------------------------------------------------------------------


def test_list_incidents_returns_200(client: TestClient) -> None:
    response = client.get("/incidents")
    assert response.status_code == 200


def test_list_incidents_contains_checkout(client: TestClient) -> None:
    response = client.get("/incidents")
    data = response.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    ids = [item["id"] for item in data]
    assert "inc_checkout_001" in ids


def test_list_incidents_summary_shape(client: TestClient) -> None:
    response = client.get("/incidents")
    data = response.json()
    item = next(d for d in data if d["id"] == "inc_checkout_001")
    assert item["title"] == "Checkout latency spike after deployment"
    assert item["severity"] == "SEV2"
    assert item["service"] == "checkout-api"
    assert "payload" not in item
    assert "gold_root_cause" not in item


# ---------------------------------------------------------------------------
# GET /incidents/{incident_id}
# ---------------------------------------------------------------------------


def test_get_incident_by_id_returns_200(client: TestClient) -> None:
    response = client.get("/incidents/inc_checkout_001")
    assert response.status_code == 200


def test_get_incident_by_id_gold_fields(client: TestClient) -> None:
    response = client.get("/incidents/inc_checkout_001")
    data = response.json()
    assert data["id"] == "inc_checkout_001"
    assert data["gold_root_cause"] == "N+1 query introduced in checkout order summary endpoint"
    assert "checkout_summary_v2 feature flag" in data["gold_safe_action"]


def test_get_incident_by_id_world_payload(client: TestClient) -> None:
    response = client.get("/incidents/inc_checkout_001")
    data = response.json()
    payload = data["payload"]

    # Symptoms
    assert any("p95 latency" in s for s in payload["symptoms"])
    assert any("DB connection pool" in s for s in payload["symptoms"])

    # Metrics
    assert "checkout-api" in payload["metrics"]
    metrics_svc = payload["metrics"]["checkout-api"]
    assert "p95_latency_ms" in metrics_svc
    assert metrics_svc["p95_latency_ms"]["before"] == 220
    assert metrics_svc["p95_latency_ms"]["after"] == 1900
    assert metrics_svc["p95_latency_ms"]["anomaly"] is True
    assert "db_pool_usage_pct" in metrics_svc

    # Logs
    assert "checkout-api" in payload["logs"]
    logs = payload["logs"]["checkout-api"]
    assert len(logs) >= 1
    assert any("timeout" in line["message"].lower() for line in logs)

    # Deploys
    deploys = payload["deploys"]
    assert len(deploys) == 1
    deploy = deploys[0]
    assert deploy["deploy_id"] == "checkout_summary_v2"
    assert deploy["minutes_before_alert"] == 12
    assert "checkout_summary_v2" in deploy["feature_flags"]
    risky = " ".join(deploy["risky_snippets"])
    assert "N+1" in risky or "per-order" in risky

    # Queries
    assert "q_order_summary" in payload["queries"]
    qplan = payload["queries"]["q_order_summary"]
    assert qplan["in_loop"] is True

    # Runbook
    assert "checkout-api" in payload["runbook"]
    runbook_svc = payload["runbook"]["checkout-api"]
    assert "latency" in runbook_svc
    notes = runbook_svc["latency"]["safety_notes"]
    assert any("feature flag" in n.lower() for n in notes)


def test_get_incident_by_id_not_found(client: TestClient) -> None:
    response = client.get("/incidents/nope")
    assert response.status_code == 404


def test_get_incident_by_id_404_detail(client: TestClient) -> None:
    response = client.get("/incidents/nonexistent_incident_xyz")
    assert response.status_code == 404
    data = response.json()
    assert "detail" in data


# ---------------------------------------------------------------------------
# Seed idempotency
# ---------------------------------------------------------------------------


def test_seed_is_idempotent(test_app) -> None:
    # Extract the engine from the override closure — run seed twice
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    with Session(engine) as s:
        seed(s)
        seed(s)

    with Session(engine) as s:
        from boundedops.db.repository import IncidentRepository

        repo = IncidentRepository(s)
        incidents = repo.list_all()
        # The full set (canonical demo incident + 11 evaluation incidents) seeds once and stays
        # stable across repeat seeding.
        assert len(incidents) == 12
        ids = {i.id for i in incidents}
        assert "inc_checkout_001" in ids
        assert "inc_012" in ids
