from fastapi.testclient import TestClient

from main import app


def test_incidents_served_through_main_app() -> None:
    with TestClient(app) as client:
        listing = client.get("/api/incidents")
        assert listing.status_code == 200
        ids = [item["id"] for item in listing.json()]
        assert "inc_checkout_001" in ids

        detail = client.get("/api/incidents/inc_checkout_001")
        assert detail.status_code == 200
        body = detail.json()
        assert "N+1" in body["gold_root_cause"]
        assert body["payload"]["symptoms"]


def test_unknown_incident_returns_404() -> None:
    with TestClient(app) as client:
        assert client.get("/api/incidents/does_not_exist").status_code == 404
