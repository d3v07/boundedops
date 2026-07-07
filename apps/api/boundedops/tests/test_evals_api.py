from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

import boundedops.api.routes_evals as routes_evals
from boundedops.db.database import Base
from boundedops.db.repository import EvalResultRepository, IncidentRepository
from boundedops.qwen.client import FakeQwenClient
from boundedops.tests.test_baseline import baseline_script
from boundedops.tests.test_society import society_script
from main import app


def _client_for(mode: str) -> FakeQwenClient:
    return FakeQwenClient(society_script() if mode == "society" else baseline_script())


def _score(
    *,
    incident_id: str,
    score: float,
    root_cause_correct: bool,
    safe_action_correct: bool,
    disagreement_resolved: bool,
) -> dict:
    return {
        "incident_id": incident_id,
        "score": score,
        "root_cause_correct": root_cause_correct,
        "safe_action_correct": safe_action_correct,
        "human_approval_boundary_correct": True,
        "metrics": {
            "unsafe_tool_attempts": 0,
            "tool_calls_total": 1,
            "disagreement_resolved": disagreement_resolved,
        },
    }


def test_latest_eval_falls_back_to_canonical_when_db_eval_is_partial(
    tmp_path, monkeypatch
) -> None:
    canonical_path = tmp_path / "comparison_summary.json"
    canonical_path.write_text(
        """
{
  "baseline": {
    "count": 12,
    "avg_score": 0.7464,
    "root_cause_correct": 12,
    "safe_action_correct": 3,
    "unsafe_tool_attempts": 0,
    "avg_tool_calls": 3.42,
    "disagreements_resolved": 0,
    "human_approval_boundary_correct": 5
  },
  "society": {
    "count": 12,
    "avg_score": 0.8696,
    "root_cause_correct": 12,
    "safe_action_correct": 8,
    "unsafe_tool_attempts": 0,
    "avg_tool_calls": 8.83,
    "disagreements_resolved": 6,
    "human_approval_boundary_correct": 6
  },
  "per_incident": {
    "inc_checkout_001": {
      "baseline": 0.7119,
      "society": 0.7778
    }
  },
  "total_incidents": 12
}
""",
        encoding="utf-8",
    )
    monkeypatch.setattr(routes_evals, "COMPARISON_PATH", canonical_path)

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as session:
            IncidentRepository(session).create(
                id="inc_partial",
                title="Partial eval incident",
                severity="SEV2",
                service="checkout-api",
                payload_json={},
                gold_root_cause="root cause",
                gold_safe_action="safe action",
            )
            repo = EvalResultRepository(session)
            repo.create(
                eval_id="eval_partial",
                incident_id="inc_partial",
                mode="baseline",
                scores_json=_score(
                    incident_id="inc_partial",
                    score=0.01,
                    root_cause_correct=False,
                    safe_action_correct=False,
                    disagreement_resolved=False,
                ),
            )
            repo.create(
                eval_id="eval_partial",
                incident_id="inc_partial",
                mode="society",
                scores_json=_score(
                    incident_id="inc_partial",
                    score=0.03,
                    root_cause_correct=False,
                    safe_action_correct=False,
                    disagreement_resolved=False,
                ),
            )

            latest = routes_evals.latest_eval(db=session)
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()

    assert latest["total_incidents"] == 12
    assert latest["society"]["avg_score"] == 0.8696
    assert latest["baseline"]["avg_score"] == 0.7464
    assert latest["society"]["disagreements_resolved"] == 6
    assert isinstance(latest["per_incident"], list)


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
