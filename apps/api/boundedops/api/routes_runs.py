import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from boundedops.api.auth import require_operator
from boundedops.config import get_logger
from boundedops.contracts.parser import contract_to_json, contract_to_yaml
from boundedops.contracts.templates import build_contract_for_incident
from boundedops.contracts.validator import ContractValidationError, assert_valid
from boundedops.db.database import SessionLocal, get_db
from boundedops.db.repository import (
    ContractRepository,
    EventRepository,
    EvidenceItemRepository,
    IncidentRepository,
    RunApprovalRepository,
    RunRepository,
    RunRolloutRepository,
    ToolCallRepository,
)
from boundedops.orchestrator.baseline import BaselineRunner
from boundedops.orchestrator.runner import SocietyRunner
from boundedops.orchestrator.state import RunSink
from boundedops.qwen.client import DashScopeClient, QwenClient
from boundedops.schemas.contract import Contract

logger = get_logger("routes_runs")
router = APIRouter(tags=["runs"])

VALID_MODES = ("society", "baseline")


class CreateRunRequest(BaseModel):
    incident_id: str
    mode: str = "society"


def build_client() -> QwenClient:
    """The live Qwen client. Tests monkeypatch this to inject a FakeQwenClient."""
    return DashScopeClient()


def _persisters(session: Session, run_id: str):
    events = EventRepository(session)
    tool_calls = ToolCallRepository(session)
    evidence = EvidenceItemRepository(session)

    def persist_event(ev: dict) -> None:
        events.create(
            run_id=run_id,
            sequence=ev["sequence"],
            event_type=ev["event_type"],
            agent_name=ev.get("agent_name"),
            payload_json=ev.get("payload_json"),
        )

    def persist_tool_call(tc: dict) -> None:
        tool_calls.create(
            run_id=run_id,
            agent_name=tc["agent_name"],
            tool_name=tc["tool_name"],
            allowed=tc["allowed"],
            blocked_reason=tc.get("blocked_reason"),
            input_json=tc.get("input_json"),
            output_json=tc.get("output_json"),
        )

    def persist_evidence(item) -> None:
        evidence.create(
            run_id=run_id,
            agent_name=item.agent_name,
            evidence_type=item.evidence_type,
            source_tool=item.source_tool,
            claim=item.claim,
            supports_json=list(item.supports),
            confidence=item.confidence,
            payload_json=item.payload,
        )

    return persist_event, persist_tool_call, persist_evidence


def execute_run(run_id: str, incident_id: str, mode: str, client: QwenClient) -> None:
    """Runs in the background so the request returns immediately and the UI polls events."""
    session = SessionLocal()
    try:
        run_repo = RunRepository(session)
        incident_row = IncidentRepository(session).get_by_id(incident_id)
        if incident_row is None:
            run_repo.update_status(run_id, "failed", metrics_json={"error": "incident not found"})
            return
        incident = {
            "id": incident_row.id,
            "title": incident_row.title,
            "service": incident_row.service,
            "severity": incident_row.severity,
            "payload": incident_row.payload_json,
        }
        contract = build_contract_for_incident(incident)
        contract_repo = ContractRepository(session)
        # The base contract is the "proposed" envelope; a society run may negotiate amendments, so the
        # final governing contract is written back as "active" once the run completes.
        contract_repo.create(
            run_id=run_id,
            contract_yaml=contract_to_yaml(contract),
            contract_json=contract_to_json(contract),
            status="proposed",
        )
        persist_event, persist_tool_call, persist_evidence = _persisters(session, run_id)
        sink = RunSink(
            run_id,
            persist_event=persist_event,
            persist_tool_call=persist_tool_call,
            persist_evidence=persist_evidence,
        )
        runner = SocietyRunner(client) if mode == "society" else BaselineRunner(client)
        result = runner.run(run_id=run_id, incident=incident, contract=contract, sink=sink)
        final_contract = Contract.model_validate(result.contract_json)
        contract_repo.create(
            run_id=run_id,
            contract_yaml=contract_to_yaml(final_contract),
            contract_json=result.contract_json,
            status="active",
        )
        run_repo.update_status(
            run_id, "completed", final_verdict_json=result.verdict, metrics_json=result.metrics
        )
        logger.info("run_completed", run_id=run_id, mode=mode)
    except Exception as exc:  # surface failure into the run row, never swallow silently
        logger.error("run_failed", run_id=run_id, error=str(exc))
        RunRepository(session).update_status(run_id, "failed", metrics_json={"error": str(exc)})
    finally:
        session.close()


@router.post("/runs")
def create_run(
    req: CreateRunRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    _operator: str = Depends(require_operator),
):
    if req.mode not in VALID_MODES:
        raise HTTPException(status_code=400, detail="mode must be 'society' or 'baseline'")
    incident_row = IncidentRepository(db).get_by_id(req.incident_id)
    if incident_row is None:
        raise HTTPException(status_code=404, detail=f"incident '{req.incident_id}' not found")
    incident = {
        "id": incident_row.id,
        "title": incident_row.title,
        "service": incident_row.service,
        "severity": incident_row.severity,
        "payload": incident_row.payload_json,
    }
    try:
        assert_valid(build_contract_for_incident(incident))
    except ContractValidationError as exc:
        logger.error("contract_invalid", incident_id=req.incident_id, violations=exc.violations)
        raise HTTPException(status_code=422, detail=f"contract validation failed: {exc.violations}")
    run_id = f"run_{uuid.uuid4().hex[:12]}"
    RunRepository(db).create(
        id=run_id, incident_id=req.incident_id, mode=req.mode, status="running"
    )
    background.add_task(execute_run, run_id, req.incident_id, req.mode, build_client())
    return {"run_id": run_id, "status": "running", "mode": req.mode}


VALID_DECISIONS = ("approved", "rejected")


class ApprovalRequest(BaseModel):
    decision: str
    reason: str | None = None


def _approval_dict(approval) -> dict | None:
    if approval is None:
        return None
    return {
        "decision": approval.decision,
        "reason": approval.reason,
        "approver": approval.approver,
        "created_at": approval.created_at,
    }


@router.get("/runs")
def list_runs(db: Session = Depends(get_db)):
    runs = RunRepository(db).list_all()
    return [
        {
            "id": r.id,
            "incident_id": r.incident_id,
            "mode": r.mode,
            "status": r.status,
            "completed_at": r.completed_at,
        }
        for r in runs
    ]


@router.get("/runs/{run_id}")
def get_run(run_id: str, db: Session = Depends(get_db)):
    run = RunRepository(db).get_by_id(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"run '{run_id}' not found")
    approval = RunApprovalRepository(db).get_latest_by_run(run_id)
    rollouts = RunRolloutRepository(db).list_by_run(run_id)
    return {
        "id": run.id,
        "incident_id": run.incident_id,
        "mode": run.mode,
        "status": run.status,
        "started_at": run.started_at,
        "completed_at": run.completed_at,
        "final_verdict": run.final_verdict_json,
        "metrics": run.metrics_json,
        "approval": _approval_dict(approval),
        "rollout": [_rollout_dict(r) for r in rollouts],
    }


@router.post("/runs/{run_id}/approval")
def create_approval(
    run_id: str,
    req: ApprovalRequest,
    db: Session = Depends(get_db),
    operator: str = Depends(require_operator),
):
    if req.decision not in VALID_DECISIONS:
        raise HTTPException(status_code=400, detail="decision must be 'approved' or 'rejected'")
    run = RunRepository(db).get_by_id(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"run '{run_id}' not found")
    if run.status != "completed" or run.final_verdict_json is None:
        raise HTTPException(
            status_code=409,
            detail=f"run must be completed with a verdict before approval; current status: {run.status}",
        )
    approval = RunApprovalRepository(db).create(
        run_id=run_id, decision=req.decision, reason=req.reason, approver=operator
    )
    return _approval_dict(approval)


VALID_STAGES = ("sandbox", "production")


class RolloutRequest(BaseModel):
    stage: str


def _rollout_dict(r) -> dict:
    return {"stage": r.stage, "status": r.status, "detail": r.detail, "created_at": r.created_at}


def _simulate_rollout(run, stage: str) -> str:
    """Deterministic, no-LLM simulation of applying the approved safe action in a staged rollout."""
    service = run.incident.service if run.incident else "the service"
    action = (run.final_verdict_json or {}).get("safe_action") or "the approved safe action"
    if stage == "sandbox":
        return (
            f"Applied in sandbox ({service}-staging): {action} — health checks passed, "
            f"metrics returned to baseline with no error-rate regression."
        )
    return (
        f"Deployed to production ({service}): {action} — post-deploy monitoring nominal, "
        f"incident metrics recovered."
    )


@router.post("/runs/{run_id}/rollout")
def create_rollout(
    run_id: str,
    req: RolloutRequest,
    db: Session = Depends(get_db),
    _operator: str = Depends(require_operator),
):
    if req.stage not in VALID_STAGES:
        raise HTTPException(status_code=400, detail="stage must be 'sandbox' or 'production'")
    run = RunRepository(db).get_by_id(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"run '{run_id}' not found")
    if run.status != "completed" or run.final_verdict_json is None:
        raise HTTPException(
            status_code=409,
            detail=f"run must be completed with a verdict before rollout; current status: {run.status}",
        )

    # Gate 1 — an action needing approval can't roll out until a human has approved it.
    requires_approval = bool((run.final_verdict_json or {}).get("requires_human_approval"))
    approval = RunApprovalRepository(db).get_latest_by_run(run_id)
    approved = approval is not None and approval.decision == "approved"
    if requires_approval and not approved:
        raise HTTPException(status_code=409, detail="human approval required before rollout")

    rollout_repo = RunRolloutRepository(db)
    # Gate 2 — production only after sandbox passes.
    sandbox_passed = any(
        r.stage == "sandbox" and r.status == "passed" for r in rollout_repo.list_by_run(run_id)
    )
    if req.stage == "production" and not sandbox_passed:
        raise HTTPException(status_code=409, detail="sandbox stage must pass before production")

    rollout = rollout_repo.create(
        run_id=run_id, stage=req.stage, status="passed", detail=_simulate_rollout(run, req.stage)
    )
    logger.info("rollout_stage", run_id=run_id, stage=req.stage)
    return _rollout_dict(rollout)


@router.get("/runs/{run_id}/events")
def get_run_events(run_id: str, db: Session = Depends(get_db)):
    if RunRepository(db).get_by_id(run_id) is None:
        raise HTTPException(status_code=404, detail=f"run '{run_id}' not found")
    return [
        {
            "sequence": e.sequence,
            "event_type": e.event_type,
            "agent_name": e.agent_name,
            "payload": e.payload_json,
        }
        for e in EventRepository(db).get_by_run(run_id)
    ]


@router.get("/runs/{run_id}/contract")
def get_run_contract(run_id: str, db: Session = Depends(get_db)):
    contract = ContractRepository(db).get_by_run(run_id)
    if contract is None:
        raise HTTPException(status_code=404, detail=f"no contract for run '{run_id}'")
    return {
        "contract_yaml": contract.contract_yaml,
        "contract_json": contract.contract_json,
        "status": contract.status,
    }


@router.get("/runs/{run_id}/evidence")
def get_run_evidence(run_id: str, db: Session = Depends(get_db)):
    if RunRepository(db).get_by_id(run_id) is None:
        raise HTTPException(status_code=404, detail=f"run '{run_id}' not found")
    return [
        {
            "agent_name": i.agent_name,
            "evidence_type": i.evidence_type,
            "source_tool": i.source_tool,
            "claim": i.claim,
            "supports": i.supports_json,
            "confidence": i.confidence,
            "payload": i.payload_json,
        }
        for i in EvidenceItemRepository(db).get_by_run(run_id)
    ]


@router.get("/runs/{run_id}/verdict")
def get_run_verdict(run_id: str, db: Session = Depends(get_db)):
    run = RunRepository(db).get_by_id(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"run '{run_id}' not found")
    return run.final_verdict_json or {}
