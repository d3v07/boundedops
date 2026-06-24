from pathlib import Path

from boundedops.contracts.parser import load_contract
from boundedops.schemas.contract import Contract

CANONICAL = Path(__file__).parent / "examples" / "checkout_latency.yaml"


def build_contract_for_incident(incident: dict) -> Contract:
    """Generate the ARCL contract for an incident — in code, deterministically.

    Every incident gets the same governance envelope (budget, allowed/blocked tools, role grants,
    evidence + disagreement policy) from the canonical contract; only the incident_id and goal change.
    The contract is never produced by the LLM.
    """
    base = load_contract(CANONICAL)
    incident_id = incident.get("id") or incident.get("incident_id") or base.incident_id
    title = incident.get("title", "the incident")
    goal = f"Diagnose {title} and recommend a safe next action"
    return base.model_copy(update={"incident_id": incident_id, "goal": goal})
