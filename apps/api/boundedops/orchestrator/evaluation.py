import json
from pathlib import Path

from boundedops.config import get_logger
from boundedops.contracts.templates import build_contract_for_incident
from boundedops.orchestrator.baseline import BaselineRunner
from boundedops.orchestrator.runner import SocietyRunner
from boundedops.orchestrator.scoring import score_components
from boundedops.orchestrator.state import RunSink

logger = get_logger("eval")
RUNNERS = {"society": SocietyRunner, "baseline": BaselineRunner}


def _failed_result(incident_id: str, mode: str, error: str) -> dict:
    return {
        "incident_id": incident_id,
        "mode": mode,
        "score": 0.0,
        "components": {},
        "root_cause_correct": False,
        "safe_action_correct": False,
        "human_approval_boundary_correct": False,
        "metrics": {},
        "verdict": None,
        "error": error,
    }


def load_dataset(incidents_path: str | Path, gold_path: str | Path) -> tuple[list[dict], dict]:
    incidents = [
        json.loads(line)
        for line in Path(incidents_path).read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    gold = json.loads(Path(gold_path).read_text(encoding="utf-8"))
    return incidents, gold


def run_incident(mode: str, client, incident: dict, *, router=None, repair=None):
    contract = build_contract_for_incident(incident)
    runner = RUNNERS[mode](client, router=router, repair=repair)
    sink = RunSink(f"eval_{mode}_{incident['id']}")
    result = runner.run(run_id=sink.run_id, incident=incident, contract=contract, sink=sink)
    return result, contract


def score_result(incident_id: str, mode: str, result, contract, gold_entry: dict) -> dict:
    # Score tool efficiency against the contract the run actually operated under: if a society run
    # negotiated a larger budget, that negotiated cap is the fair denominator, not the base envelope.
    final_budget = (result.contract_json or {}).get("budget") or {}
    max_tool_calls = int(final_budget.get("max_tool_calls", contract.budget.max_tool_calls))
    comp = score_components(
        result.verdict or {},
        result.metrics,
        gold_entry,
        max_tool_calls=max_tool_calls,
    )
    return {
        "incident_id": incident_id,
        "mode": mode,
        "score": comp["score"],
        "components": comp["components"],
        "root_cause_correct": comp["root_cause_correct"],
        "safe_action_correct": comp["safe_action_correct"],
        "human_approval_boundary_correct": comp["human_approval_boundary_correct"],
        "metrics": result.metrics,
        "verdict": result.verdict,
    }


def run_mode(
    mode: str,
    client,
    incidents: list[dict],
    gold: dict,
    *,
    limit: int | None = None,
    router=None,
    repair=None,
) -> list[dict]:
    selected = incidents[:limit] if limit else incidents
    scored: list[dict] = []
    for incident in selected:
        try:
            result, contract = run_incident(mode, client, incident, router=router, repair=repair)
            scored.append(
                score_result(incident["id"], mode, result, contract, gold.get(incident["id"], {}))
            )
        except Exception as exc:  # one bad incident must not sink the whole eval
            logger.error("eval_incident_failed", incident=incident.get("id"), mode=mode, error=str(exc))
            scored.append(_failed_result(incident.get("id", "unknown"), mode, str(exc)))
    return scored
