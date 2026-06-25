from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import case, func
from sqlalchemy.orm import Session

from boundedops.db.models import (
    Contract,
    EvalResult,
    Event,
    EvidenceItem,
    Incident,
    Run,
    RunApproval,
    RunRollout,
    ToolCall,
)


class IncidentRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def list_all(self) -> list[Incident]:
        return self._session.query(Incident).all()

    def get_by_id(self, incident_id: str) -> Optional[Incident]:
        return self._session.get(Incident, incident_id)

    def create(
        self,
        *,
        id: str,
        title: str,
        severity: str,
        service: str,
        payload_json: dict,
        gold_root_cause: str,
        gold_safe_action: str,
    ) -> Incident:
        incident = Incident(
            id=id,
            title=title,
            severity=severity,
            service=service,
            payload_json=payload_json,
            gold_root_cause=gold_root_cause,
            gold_safe_action=gold_safe_action,
        )
        self._session.add(incident)
        self._session.commit()
        self._session.refresh(incident)
        return incident

    def upsert(
        self,
        *,
        id: str,
        title: str,
        severity: str,
        service: str,
        payload_json: dict,
        gold_root_cause: str,
        gold_safe_action: str,
    ) -> Incident:
        existing = self.get_by_id(id)
        if existing is None:
            return self.create(
                id=id,
                title=title,
                severity=severity,
                service=service,
                payload_json=payload_json,
                gold_root_cause=gold_root_cause,
                gold_safe_action=gold_safe_action,
            )
        existing.title = title
        existing.severity = severity
        existing.service = service
        existing.payload_json = payload_json
        existing.gold_root_cause = gold_root_cause
        existing.gold_safe_action = gold_safe_action
        self._session.commit()
        self._session.refresh(existing)
        return existing


class RunRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def create(
        self,
        *,
        id: str,
        incident_id: str,
        mode: str,
        status: str,
    ) -> Run:
        run = Run(
            id=id,
            incident_id=incident_id,
            mode=mode,
            status=status,
        )
        self._session.add(run)
        self._session.commit()
        self._session.refresh(run)
        return run

    def list_all(self) -> list[Run]:
        return (
            self._session.query(Run).order_by(Run.started_at.desc()).all()
        )

    def get_by_incident(self, incident_id: str) -> list[Run]:
        return self._session.query(Run).filter(Run.incident_id == incident_id).all()

    def get_by_id(self, run_id: str) -> Optional[Run]:
        return self._session.get(Run, run_id)

    def update_status(
        self,
        run_id: str,
        status: str,
        *,
        final_verdict_json: Optional[dict] = None,
        metrics_json: Optional[dict] = None,
        completed_at: Optional[datetime] = None,
    ) -> Optional[Run]:
        run = self.get_by_id(run_id)
        if run is None:
            return None
        run.status = status
        if final_verdict_json is not None:
            run.final_verdict_json = final_verdict_json
        if metrics_json is not None:
            run.metrics_json = metrics_json
        run.completed_at = completed_at or datetime.now(timezone.utc)
        self._session.commit()
        self._session.refresh(run)
        return run


class EventRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def create(
        self,
        *,
        run_id: str,
        sequence: int,
        event_type: str,
        agent_name: Optional[str] = None,
        payload_json: Optional[dict] = None,
    ) -> Event:
        event = Event(
            run_id=run_id,
            sequence=sequence,
            event_type=event_type,
            agent_name=agent_name,
            payload_json=payload_json,
        )
        self._session.add(event)
        self._session.commit()
        self._session.refresh(event)
        return event

    def get_by_run(self, run_id: str) -> list[Event]:
        return (
            self._session.query(Event).filter(Event.run_id == run_id).order_by(Event.sequence).all()
        )


class EvidenceItemRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def create(
        self,
        *,
        run_id: str,
        agent_name: str,
        evidence_type: str,
        source_tool: str,
        claim: str,
        supports_json: Optional[list] = None,
        confidence: float,
        payload_json: Optional[dict] = None,
    ) -> EvidenceItem:
        item = EvidenceItem(
            run_id=run_id,
            agent_name=agent_name,
            evidence_type=evidence_type,
            source_tool=source_tool,
            claim=claim,
            supports_json=supports_json,
            confidence=confidence,
            payload_json=payload_json,
        )
        self._session.add(item)
        self._session.commit()
        self._session.refresh(item)
        return item

    def get_by_run(self, run_id: str) -> list[EvidenceItem]:
        return self._session.query(EvidenceItem).filter(EvidenceItem.run_id == run_id).all()


class ToolCallRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def create(
        self,
        *,
        run_id: str,
        agent_name: str,
        tool_name: str,
        allowed: bool,
        blocked_reason: Optional[str] = None,
        input_json: Optional[dict] = None,
        output_json: Optional[dict] = None,
    ) -> ToolCall:
        tc = ToolCall(
            run_id=run_id,
            agent_name=agent_name,
            tool_name=tool_name,
            allowed=allowed,
            blocked_reason=blocked_reason,
            input_json=input_json,
            output_json=output_json,
        )
        self._session.add(tc)
        self._session.commit()
        self._session.refresh(tc)
        return tc

    def get_by_run(self, run_id: str) -> list[ToolCall]:
        return self._session.query(ToolCall).filter(ToolCall.run_id == run_id).all()


class RunApprovalRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def create(
        self,
        *,
        run_id: str,
        decision: str,
        reason: Optional[str] = None,
        approver: Optional[str] = None,
    ) -> RunApproval:
        approval = RunApproval(run_id=run_id, decision=decision, reason=reason, approver=approver)
        self._session.add(approval)
        self._session.commit()
        self._session.refresh(approval)
        return approval

    def get_latest_by_run(self, run_id: str) -> Optional[RunApproval]:
        return (
            self._session.query(RunApproval)
            .filter(RunApproval.run_id == run_id)
            .order_by(RunApproval.id.desc())
            .first()
        )


class RunRolloutRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def create(
        self, *, run_id: str, stage: str, status: str, detail: Optional[str] = None
    ) -> RunRollout:
        rollout = RunRollout(run_id=run_id, stage=stage, status=status, detail=detail)
        self._session.add(rollout)
        self._session.commit()
        self._session.refresh(rollout)
        return rollout

    def list_by_run(self, run_id: str) -> list[RunRollout]:
        return (
            self._session.query(RunRollout)
            .filter(RunRollout.run_id == run_id)
            .order_by(RunRollout.id.asc())
            .all()
        )


class EvalResultRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def create(
        self,
        *,
        eval_id: str,
        incident_id: str,
        mode: str,
        scores_json: Optional[dict] = None,
    ) -> EvalResult:
        result = EvalResult(
            eval_id=eval_id,
            incident_id=incident_id,
            mode=mode,
            scores_json=scores_json,
        )
        self._session.add(result)
        self._session.commit()
        self._session.refresh(result)
        return result

    def get_by_incident(self, incident_id: str) -> list[EvalResult]:
        return self._session.query(EvalResult).filter(EvalResult.incident_id == incident_id).all()

    def get_by_run_mode(self, incident_id: str, mode: str) -> list[EvalResult]:
        return (
            self._session.query(EvalResult)
            .filter(EvalResult.incident_id == incident_id, EvalResult.mode == mode)
            .all()
        )

    def list_by_eval(self, eval_id: str) -> list[EvalResult]:
        return self._session.query(EvalResult).filter(EvalResult.eval_id == eval_id).all()

    def latest_eval_id(self) -> Optional[str]:
        row = (
            self._session.query(EvalResult)
            .order_by(EvalResult.created_at.desc(), EvalResult.id.desc())
            .first()
        )
        return row.eval_id if row else None

    def best_eval_id(self) -> Optional[str]:
        """The most recent eval covering the most incidents, so a small partial run never
        clobbers a full benchmark in the UI. Ties on coverage broken by most-recent row id."""
        rows = (
            self._session.query(
                EvalResult.eval_id,
                func.count(func.distinct(EvalResult.incident_id)).label("n"),
                func.max(EvalResult.id).label("maxid"),
            )
            .group_by(EvalResult.eval_id)
            .all()
        )
        if not rows:
            return None
        best = max(rows, key=lambda r: (r.n, r.maxid))
        return best.eval_id


class ContractRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def create(
        self,
        *,
        run_id: str,
        contract_yaml: Optional[str] = None,
        contract_json: Optional[dict] = None,
        status: str = "active",
    ) -> Contract:
        contract = Contract(
            run_id=run_id,
            contract_yaml=contract_yaml,
            contract_json=contract_json,
            status=status,
        )
        self._session.add(contract)
        self._session.commit()
        self._session.refresh(contract)
        return contract

    def get_by_run(self, run_id: str) -> Optional[Contract]:
        # Prefer the negotiated "active" contract over the pre-run "proposed" base.
        return (
            self._session.query(Contract)
            .filter(Contract.run_id == run_id)
            .order_by(case((Contract.status == "active", 0), else_=1), Contract.id.desc())
            .first()
        )
