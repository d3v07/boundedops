from fastapi.testclient import TestClient

import boundedops.api.routes_evals as routes_evals
from boundedops.qwen.client import FakeQwenClient
from boundedops.tests.test_baseline import baseline_script
from boundedops.tests.test_society import society_script
from main import app


def _client_for(mode: str) -> FakeQwenClient:
    return FakeQwenClient(society_script() if mode == "society" else baseline_script())


def test_eval_run_then_latest_and_results(monkeypatch) -> None:
    monkeypatch.setattr(routes_evals, "build_eval_client", _client_for)
    with TestClient(app) as client:
        resp = client.post("/api/evals/run", json={"limit": 1, "modes": ["baseline", "society"]})
        assert resp.status_code == 200
        eval_id = resp.json()["eval_id"]

        # /evals/latest returns the most COMPLETE eval (a 1-incident partial never clobbers a
        # full benchmark), so its id may differ from this partial run — just assert a valid
        # comparison. The run itself is verified deterministically via results-by-id below.
        latest = client.get("/api/evals/latest").json()
        assert "society" in latest and "baseline" in latest
        assert latest["society"]["avg_score"] >= latest["baseline"]["avg_score"]

        results = client.get(f"/api/evals/results/{eval_id}").json()
        assert len(results["results"]) == 2  # one incident x two modes


def test_eval_results_unknown_id_404() -> None:
    with TestClient(app) as client:
        assert client.get("/api/evals/results/nope").status_code == 404
