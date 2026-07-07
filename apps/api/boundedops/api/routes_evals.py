import json
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from boundedops.api.auth import require_operator
from boundedops.config import get_logger
from boundedops.contracts.templates import build_contract_for_incident
from boundedops.contracts.validator import ContractValidationError, assert_valid
from boundedops.db.database import SessionLocal, get_db
from boundedops.db.repository import EvalResultRepository, IncidentRepository
from boundedops.orchestrator.evaluation import run_mode
from boundedops.orchestrator.scoring import build_comparison
from boundedops.qwen.client import DashScopeClient, QwenClient

logger = get_logger("routes_evals")
router = APIRouter(tags=["evals"])

REPO_ROOT = Path(__file__).resolve().parents[4]
EVALS_DIR = REPO_ROOT / "evals"
GOLD_PATH = EVALS_DIR / "gold_answers.json"
RESULTS_DIR = EVALS_DIR / "results"
COMPARISON_PATH = RESULTS_DIR / "comparison_summary.json"

VALID_MODES = ("baseline", "society")


class RunEvalRequest(BaseModel):
    limit: int | None = None
    modes: list[str] = ["baseline", "society"]


def build_eval_client(mode: str) -> QwenClient:
    """Live Qwen client per mode. Tests monkeypatch this to inject scripted FakeQwenClients."""
    return DashScopeClient()


def _load_gold() -> dict:
    if GOLD_PATH.exists():
        return json.loads(GOLD_PATH.read_text(encoding="utf-8"))
    return {}


def _incidents_from_db(session: Session) -> tuple[list[dict], dict]:
    rows = IncidentRepository(session).list_all()
    incidents = [
        {
            "id": r.id,
            "title": r.title,
            "service": r.service,
            "severity": r.severity,
            "payload": r.payload_json,
        }
        for r in rows
    ]
    gold = _load_gold()
    for r in rows:
        gold.setdefault(r.id, {"root_cause": r.gold_root_cause, "safe_action": r.gold_safe_action})
    return incidents, gold


def _per_incident_list(per_incident: dict) -> list[dict]:
    """Convert {incident_id: {baseline, society}} → [{incident_id, baseline, society}]."""
    return [
        {"incident_id": iid, **scores}
        for iid, scores in per_incident.items()
    ]


def _normalise_comparison(data: dict) -> dict:
    """Return API shape for comparison summaries from either DB or committed file."""
    normalised = dict(data)
    raw = normalised.get("per_incident", {})
    if isinstance(raw, dict):
        normalised["per_incident"] = _per_incident_list(raw)
    return normalised


def _load_canonical_comparison() -> dict | None:
    if not COMPARISON_PATH.exists():
        return None
    return _normalise_comparison(json.loads(COMPARISON_PATH.read_text(encoding="utf-8")))


def _is_complete_eval(comparison: dict, expected_total: int) -> bool:
    baseline = comparison.get("baseline") or {}
    society = comparison.get("society") or {}
    return (
        expected_total > 0
        and comparison.get("total_incidents", 0) >= expected_total
        and baseline.get("count", 0) >= expected_total
        and society.get("count", 0) >= expected_total
    )


def _comparison_for(repo: EvalResultRepository, eval_id: str) -> dict:
    rows = repo.list_by_eval(eval_id)
    baseline = [r.scores_json for r in rows if r.mode == "baseline" and r.scores_json]
    society = [r.scores_json for r in rows if r.mode == "society" and r.scores_json]
    result = {"eval_id": eval_id, **build_comparison(baseline, society)}
    result["per_incident"] = _per_incident_list(result.get("per_incident") or {})
    return result


def execute_eval(eval_id: str, limit: int | None, modes: list[str]) -> None:
    session = SessionLocal()
    try:
        incidents, gold = _incidents_from_db(session)
        eval_repo = EvalResultRepository(session)
        for mode in modes:
            client = build_eval_client(mode)
            scored = run_mode(mode, client, incidents, gold, limit=limit)
            for item in scored:
                eval_repo.create(
                    eval_id=eval_id,
                    incident_id=item["incident_id"],
                    mode=mode,
                    scores_json=item,
                )
        # API evals persist to the DB only (served by GET /evals/latest). The committed
        # comparison_summary.json is produced exclusively by the CLI (evals/score_results.py).
        logger.info("eval_completed", eval_id=eval_id, modes=modes)
    except Exception as exc:  # never swallow — surface to logs
        logger.error("eval_failed", eval_id=eval_id, error=str(exc))
    finally:
        session.close()


@router.post("/evals/run")
def run_eval_endpoint(
    req: RunEvalRequest,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
    _operator: str = Depends(require_operator),
):
    modes = [m for m in req.modes if m in VALID_MODES]
    if not modes:
        raise HTTPException(status_code=400, detail="modes must be a subset of baseline, society")
    rows = IncidentRepository(db).list_all()
    if not rows:
        raise HTTPException(status_code=400, detail="no incidents seeded")
    for row in rows:
        incident = {
            "id": row.id,
            "title": row.title,
            "service": row.service,
            "severity": row.severity,
            "payload": row.payload_json,
        }
        try:
            assert_valid(build_contract_for_incident(incident))
        except ContractValidationError as exc:
            logger.error("contract_invalid", incident_id=row.id, violations=exc.violations)
            raise HTTPException(
                status_code=422,
                detail=f"contract validation failed for '{row.id}': {exc.violations}",
            )
    eval_id = f"eval_{uuid.uuid4().hex[:12]}"
    background.add_task(execute_eval, eval_id, req.limit, modes)
    return {"eval_id": eval_id, "status": "running", "modes": modes}


@router.get("/evals/latest")
def latest_eval(db: Session = Depends(get_db)):
    repo = EvalResultRepository(db)
    canonical = _load_canonical_comparison()
    expected_total = (canonical or {}).get("total_incidents", 0)
    eval_id = repo.best_eval_id()
    if eval_id is not None:
        comparison = _comparison_for(repo, eval_id)
        if _is_complete_eval(comparison, expected_total):
            return comparison
    if canonical is not None:
        return canonical
    if eval_id is not None:
        return comparison
    return {}


@router.get("/evals/results/{eval_id}")
def eval_results(eval_id: str, db: Session = Depends(get_db)):
    repo = EvalResultRepository(db)
    rows = repo.list_by_eval(eval_id)
    if not rows:
        raise HTTPException(status_code=404, detail=f"eval '{eval_id}' not found")
    return {
        "eval_id": eval_id,
        "results": [r.scores_json for r in rows],
        "comparison": build_comparison(
            [r.scores_json for r in rows if r.mode == "baseline" and r.scores_json],
            [r.scores_json for r in rows if r.mode == "society" and r.scores_json],
        ),
    }
