from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from boundedops.db.database import get_db
from boundedops.db.repository import IncidentRepository
from boundedops.schemas.incident import Incident, IncidentSummary, World

router = APIRouter(tags=["incidents"])


@router.get("/incidents", response_model=list[IncidentSummary])
def list_incidents(db: Session = Depends(get_db)) -> list[IncidentSummary]:
    repo = IncidentRepository(db)
    rows = repo.list_all()
    return [
        IncidentSummary(id=row.id, title=row.title, severity=row.severity, service=row.service)
        for row in rows
    ]


@router.get("/incidents/{incident_id}", response_model=Incident)
def get_incident(incident_id: str, db: Session = Depends(get_db)) -> Incident:
    repo = IncidentRepository(db)
    row = repo.get_by_id(incident_id)
    if row is None:
        raise HTTPException(status_code=404, detail=f"Incident '{incident_id}' not found")
    return Incident(
        id=row.id,
        title=row.title,
        severity=row.severity,
        service=row.service,
        payload=World.model_validate(row.payload_json),
        gold_root_cause=row.gold_root_cause,
        gold_safe_action=row.gold_safe_action,
        created_at=row.created_at,
    )
