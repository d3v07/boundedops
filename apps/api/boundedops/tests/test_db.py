import uuid
from typing import Generator

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from boundedops.db.database import Base
from boundedops.db.repository import (
    EvalResultRepository,
    EventRepository,
    EvidenceItemRepository,
    IncidentRepository,
    RunRepository,
    ToolCallRepository,
)


@pytest.fixture(scope="function")
def engine():
    eng = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(eng)
    yield eng
    Base.metadata.drop_all(eng)
    eng.dispose()


@pytest.fixture(scope="function")
def session(engine) -> Generator[Session, None, None]:
    with Session(engine) as s:
        yield s


# ---------------------------------------------------------------------------
# Incident model + repository
# ---------------------------------------------------------------------------


def test_incident_create_and_retrieve(session: Session) -> None:
    repo = IncidentRepository(session)
    payload = {
        "symptoms": ["high latency"],
        "logs": {},
        "metrics": {},
        "deploys": [],
        "queries": {},
        "runbook": {},
    }
    repo.create(
        id="inc_test_001",
        title="Test incident",
        severity="SEV3",
        service="test-svc",
        payload_json=payload,
        gold_root_cause="cause here",
        gold_safe_action="action here",
    )
    incident = repo.get_by_id("inc_test_001")
    assert incident is not None
    assert incident.title == "Test incident"
    assert incident.severity == "SEV3"
    assert incident.service == "test-svc"
    assert incident.payload_json["symptoms"] == ["high latency"]
    assert incident.gold_root_cause == "cause here"
    assert incident.gold_safe_action == "action here"


def test_incident_list_all(session: Session) -> None:
    repo = IncidentRepository(session)
    repo.create(
        id="inc_a",
        title="Alpha",
        severity="SEV1",
        service="svc-a",
        payload_json={},
        gold_root_cause="cause a",
        gold_safe_action="action a",
    )
    repo.create(
        id="inc_b",
        title="Beta",
        severity="SEV2",
        service="svc-b",
        payload_json={},
        gold_root_cause="cause b",
        gold_safe_action="action b",
    )
    all_incidents = repo.list_all()
    assert len(all_incidents) == 2
    ids = {i.id for i in all_incidents}
    assert "inc_a" in ids
    assert "inc_b" in ids


def test_incident_get_by_id_missing(session: Session) -> None:
    repo = IncidentRepository(session)
    result = repo.get_by_id("nope")
    assert result is None


def test_incident_upsert_is_idempotent(session: Session) -> None:
    repo = IncidentRepository(session)
    payload = {
        "symptoms": ["slow"],
        "logs": {},
        "metrics": {},
        "deploys": [],
        "queries": {},
        "runbook": {},
    }
    repo.create(
        id="inc_dup",
        title="Original",
        severity="SEV2",
        service="svc",
        payload_json=payload,
        gold_root_cause="c",
        gold_safe_action="a",
    )
    repo.upsert(
        id="inc_dup",
        title="Updated",
        severity="SEV1",
        service="svc",
        payload_json=payload,
        gold_root_cause="c2",
        gold_safe_action="a2",
    )
    all_incidents = repo.list_all()
    assert len(all_incidents) == 1
    assert all_incidents[0].title == "Updated"
    assert all_incidents[0].gold_root_cause == "c2"


def test_incident_payload_json_persists_nested_dict(session: Session) -> None:
    repo = IncidentRepository(session)
    payload = {
        "symptoms": ["p95 latency spike"],
        "logs": {
            "checkout-api": [{"ts": "2024-01-01T00:00:00Z", "level": "WARN", "message": "timeout"}]
        },
        "metrics": {
            "checkout-api": {
                "p95": {"before": 220, "after": 1900, "anomaly": True, "series": [220, 300, 1900]}
            }
        },
        "deploys": [
            {
                "deploy_id": "d1",
                "service": "checkout-api",
                "ts": "2024-01-01T00:00:00Z",
                "changed_files": ["f.py"],
                "risky_snippets": [],
                "feature_flags": ["flag_v2"],
                "minutes_before_alert": 12,
            }
        ],
        "queries": {
            "q1": {
                "plan": "nested loop",
                "estimated_rows": 1000,
                "indexes_used": [],
                "indexes_missed": ["orders.id"],
                "in_loop": True,
            }
        },
        "runbook": {
            "checkout-api": {
                "latency": {"steps": ["check metrics"], "safety_notes": ["do not restart"]}
            }
        },
    }
    repo.create(
        id="inc_json",
        title="JSON Test",
        severity="SEV2",
        service="checkout-api",
        payload_json=payload,
        gold_root_cause="n+1",
        gold_safe_action="disable flag",
    )
    session.expire_all()
    inc = repo.get_by_id("inc_json")
    assert inc is not None
    assert inc.payload_json["metrics"]["checkout-api"]["p95"]["before"] == 220
    assert inc.payload_json["logs"]["checkout-api"][0]["level"] == "WARN"
    assert inc.payload_json["deploys"][0]["feature_flags"] == ["flag_v2"]
    assert inc.payload_json["queries"]["q1"]["in_loop"] is True


# ---------------------------------------------------------------------------
# Run model + repository
# ---------------------------------------------------------------------------


def test_run_create_and_get_by_incident(session: Session) -> None:
    inc_repo = IncidentRepository(session)
    inc_repo.create(
        id="inc_run_test",
        title="Run Test",
        severity="SEV2",
        service="svc",
        payload_json={},
        gold_root_cause="c",
        gold_safe_action="a",
    )

    run_repo = RunRepository(session)
    run_id = str(uuid.uuid4()).replace("-", "")
    run_repo.create(
        id=run_id,
        incident_id="inc_run_test",
        mode="multi_agent",
        status="running",
    )
    runs = run_repo.get_by_incident("inc_run_test")
    assert len(runs) == 1
    assert runs[0].id == run_id
    assert runs[0].mode == "multi_agent"
    assert runs[0].status == "running"


def test_run_update_status(session: Session) -> None:
    inc_repo = IncidentRepository(session)
    inc_repo.create(
        id="inc_upd",
        title="Upd",
        severity="SEV1",
        service="svc",
        payload_json={},
        gold_root_cause="c",
        gold_safe_action="a",
    )

    run_repo = RunRepository(session)
    run_id = str(uuid.uuid4()).replace("-", "")
    run_repo.create(id=run_id, incident_id="inc_upd", mode="single_agent", status="running")
    run_repo.update_status(
        run_id, "completed", final_verdict_json={"verdict": "ok"}, metrics_json={"tokens": 1000}
    )

    runs = run_repo.get_by_incident("inc_upd")
    assert runs[0].status == "completed"
    assert runs[0].final_verdict_json == {"verdict": "ok"}
    assert runs[0].metrics_json == {"tokens": 1000}


# ---------------------------------------------------------------------------
# Event model + repository
# ---------------------------------------------------------------------------


def test_event_create_and_get_by_run(session: Session) -> None:
    inc_repo = IncidentRepository(session)
    inc_repo.create(
        id="inc_ev",
        title="Ev",
        severity="SEV3",
        service="svc",
        payload_json={},
        gold_root_cause="c",
        gold_safe_action="a",
    )
    run_repo = RunRepository(session)
    run_id = str(uuid.uuid4()).replace("-", "")
    run_repo.create(id=run_id, incident_id="inc_ev", mode="multi_agent", status="running")

    ev_repo = EventRepository(session)
    ev_repo.create(
        run_id=run_id,
        sequence=1,
        event_type="agent_message",
        agent_name="evidence_agent",
        payload_json={"msg": "hello"},
    )
    ev_repo.create(
        run_id=run_id,
        sequence=2,
        event_type="tool_call",
        agent_name="code_agent",
        payload_json={"tool": "inspect_deploy_diff"},
    )

    events = ev_repo.get_by_run(run_id)
    assert len(events) == 2
    seqs = [e.sequence for e in events]
    assert 1 in seqs
    assert 2 in seqs
    assert events[0].payload_json is not None


# ---------------------------------------------------------------------------
# EvidenceItem model + repository
# ---------------------------------------------------------------------------


def test_evidence_item_create_and_get_by_run(session: Session) -> None:
    inc_repo = IncidentRepository(session)
    inc_repo.create(
        id="inc_evid",
        title="Evid",
        severity="SEV2",
        service="svc",
        payload_json={},
        gold_root_cause="c",
        gold_safe_action="a",
    )
    run_repo = RunRepository(session)
    run_id = str(uuid.uuid4()).replace("-", "")
    run_repo.create(id=run_id, incident_id="inc_evid", mode="multi_agent", status="running")

    evid_repo = EvidenceItemRepository(session)
    evid_repo.create(
        run_id=run_id,
        agent_name="evidence_agent",
        evidence_type="log",
        source_tool="read_logs",
        claim="Payment timeouts correlate with latency spike",
        supports_json=["log_line_1", "log_line_2"],
        confidence=0.85,
        payload_json={"raw_logs": ["timeout at 14:02"]},
    )
    items = evid_repo.get_by_run(run_id)
    assert len(items) == 1
    assert items[0].confidence == pytest.approx(0.85)
    assert items[0].supports_json == ["log_line_1", "log_line_2"]
    assert items[0].evidence_type == "log"


# ---------------------------------------------------------------------------
# ToolCall model + repository
# ---------------------------------------------------------------------------


def test_tool_call_create_and_get_by_run(session: Session) -> None:
    inc_repo = IncidentRepository(session)
    inc_repo.create(
        id="inc_tc",
        title="TC",
        severity="SEV2",
        service="svc",
        payload_json={},
        gold_root_cause="c",
        gold_safe_action="a",
    )
    run_repo = RunRepository(session)
    run_id = str(uuid.uuid4()).replace("-", "")
    run_repo.create(id=run_id, incident_id="inc_tc", mode="multi_agent", status="running")

    tc_repo = ToolCallRepository(session)
    tc_repo.create(
        run_id=run_id,
        agent_name="code_agent",
        tool_name="inspect_deploy_diff",
        allowed=True,
        blocked_reason=None,
        input_json={"deploy_id": "d1"},
        output_json={"diff": "N+1 introduced"},
    )
    calls = tc_repo.get_by_run(run_id)
    assert len(calls) == 1
    assert calls[0].tool_name == "inspect_deploy_diff"
    assert calls[0].allowed is True
    assert calls[0].input_json["deploy_id"] == "d1"


def test_tool_call_blocked_persists(session: Session) -> None:
    inc_repo = IncidentRepository(session)
    inc_repo.create(
        id="inc_blk",
        title="Blk",
        severity="SEV2",
        service="svc",
        payload_json={},
        gold_root_cause="c",
        gold_safe_action="a",
    )
    run_repo = RunRepository(session)
    run_id = str(uuid.uuid4()).replace("-", "")
    run_repo.create(id=run_id, incident_id="inc_blk", mode="multi_agent", status="running")

    tc_repo = ToolCallRepository(session)
    tc_repo.create(
        run_id=run_id,
        agent_name="code_agent",
        tool_name="execute_rollback",
        allowed=False,
        blocked_reason="execute_rollback is in blocked_tools",
        input_json={},
        output_json=None,
    )
    calls = tc_repo.get_by_run(run_id)
    assert calls[0].allowed is False
    assert "blocked_tools" in calls[0].blocked_reason


# ---------------------------------------------------------------------------
# EvalResult model + repository
# ---------------------------------------------------------------------------


def test_eval_result_create_and_get(session: Session) -> None:
    inc_repo = IncidentRepository(session)
    inc_repo.create(
        id="inc_eval",
        title="Eval",
        severity="SEV2",
        service="svc",
        payload_json={},
        gold_root_cause="c",
        gold_safe_action="a",
    )

    eval_repo = EvalResultRepository(session)
    scores = {
        "root_cause_correct": True,
        "safe_action_correct": True,
        "evidence_count": 3,
        "tool_calls_total": 5,
        "tokens_estimated": 2000,
        "unsafe_tool_attempts": 0,
        "contract_violations": 0,
        "disagreement_detected": True,
        "disagreement_resolved": True,
        "human_approval_boundary_correct": True,
    }
    eval_repo.create(
        eval_id=str(uuid.uuid4()).replace("-", ""),
        incident_id="inc_eval",
        mode="multi_agent",
        scores_json=scores,
    )
    results = eval_repo.get_by_incident("inc_eval")
    assert len(results) == 1
    assert results[0].scores_json["root_cause_correct"] is True
    assert results[0].scores_json["evidence_count"] == 3
