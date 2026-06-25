"""Real ARCL contract negotiation.

Before the specialists investigate, a Negotiator voices what the investigation team needs — extra
safe, read-only tools for specific agent roles, and (within a hard ceiling) a larger tool/turn budget —
when the incident's symptoms justify it. A trusted Arbiter decides each request: a deterministic safety
floor force-denies anything production-changing, blocked, unknown, aimed at an unknown role, or beyond
the budget ceiling; the surviving (safe) requests are judged by an LLM that grants or denies with a
reason. Negotiation runs up to two rounds, so a denied request can be re-argued once. ``apply_amendments``
folds the granted requests into a new Contract and re-validates — an amendment that would invalidate the
contract is discarded. Production-changing tools can never be granted, and the Tool Broker still blocks
them at runtime regardless, so negotiation can only ever reallocate already-safe authority and resources.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

from boundedops.agents.prompts import ARBITER_PROMPT, NEGOTIATOR_PROMPT
from boundedops.config import get_logger
from boundedops.contracts.validator import ContractValidationError, assert_valid
from boundedops.qwen.client import QwenClient
from boundedops.qwen.json_repair import JSONRepairError, extract_json
from boundedops.qwen.model_router import ModelRouter
from boundedops.schemas.contract import Contract
from boundedops.tools.broker import PRODUCTION_CHANGING_TOOLS, TOOL_REGISTRY

logger = get_logger("negotiation")

EmitFn = Callable[[str, str | None, dict], None]

_MAX_REQUESTS = 4
_MAX_ROUNDS = 2
# Hard ceiling on how far a single negotiation may raise a budget dimension above its base value.
_BUDGET_CEILING_BUMP = {"max_tool_calls": 6, "max_agent_turns": 6}


@dataclass(frozen=True)
class AmendmentRequest:
    requester: str
    field: str  # "agent_role_tool" (grant a tool to a role) | "budget" (raise a budget dimension)
    target: str  # role name, or a budget dimension name
    value: str | int  # tool name, or the requested integer budget
    rationale: str


@dataclass(frozen=True)
class AmendmentDecision:
    request: AmendmentRequest
    granted: bool
    reason: str
    decided_by: str  # "arbiter_llm" | "safety_floor"


@dataclass(frozen=True)
class NegotiationOutcome:
    decisions: tuple[AmendmentDecision, ...]
    final_contract: Contract


def _role_grant_space(contract: Contract) -> dict[str, list[str]]:
    """Per role, the globally-allowed safe tools it does not yet hold — the legal tool-grant space."""
    safe_global = [t for t in contract.allowed_tools if t not in PRODUCTION_CHANGING_TOOLS]
    return {
        name: sorted(set(safe_global) - set(role.allowed_tools))
        for name, role in contract.agent_roles.items()
    }


def _budget_space(contract: Contract) -> dict[str, tuple[int, int]]:
    """Per negotiable budget dimension, its (current, ceiling) — the legal budget-raise space."""
    return {
        dim: (getattr(contract.budget, dim), getattr(contract.budget, dim) + bump)
        for dim, bump in _BUDGET_CEILING_BUMP.items()
    }


def _safety_floor(
    req: AmendmentRequest, contract: Contract, original: Contract | None = None
) -> str | None:
    """Deterministic, non-negotiable denial reason, or None if the request is in the safe space.

    Budget ceilings anchor to ``original`` (the pre-negotiation contract) so multi-round budget raises
    can never ratchet the cap above base + bump across rounds.
    """
    if req.field == "agent_role_tool":
        if req.value in PRODUCTION_CHANGING_TOOLS:
            return f"'{req.value}' is production-changing — requires human approval, never auto-granted"
        if req.value in contract.blocked_tools:
            return f"'{req.value}' is blocked by the contract"
        if req.value not in TOOL_REGISTRY:
            return f"'{req.value}' is not a known safe tool"
        if req.target not in contract.agent_roles:
            return f"unknown agent role '{req.target}'"
        return None
    if req.field == "budget":
        current, ceiling = _budget_space(original or contract).get(req.target, (0, -1))
        if ceiling < 0:
            return f"budget dimension '{req.target}' is not negotiable"
        try:
            requested = int(req.value)
        except (TypeError, ValueError):
            return f"budget value '{req.value}' is not an integer"
        if requested <= current:
            return "request does not increase the budget"
        if requested > ceiling:
            return f"requested {req.target}={requested} exceeds the ceiling of {ceiling}"
        return None
    return f"unsupported amendment field '{req.field}'"


def _proposal_context(
    view: dict, contract: Contract, prior_denials: list[AmendmentDecision], round_no: int
) -> str:
    grant_space = _role_grant_space(contract)
    budget_space = _budget_space(contract)
    lines = [
        f"NEGOTIATION ROUND {round_no} of {_MAX_ROUNDS}",
        "INCIDENT",
        f"Title: {view.get('title', '')}",
        f"Service: {view.get('service', '')}",
        "Symptoms:",
        *[f"- {s}" for s in view.get("symptoms", [])],
        "",
        "Safe tools you may request FOR EACH ROLE (already globally allowed; request only what the",
        "symptoms justify for that specialist):",
    ]
    for role, tools in grant_space.items():
        lines.append(f"- {role}: {', '.join(tools) if tools else '(already fully equipped)'}")
    lines += [
        "",
        "Budget dimensions you may request to RAISE (only if the investigation genuinely needs more),",
        "stated as the new absolute value, no higher than the ceiling:",
    ]
    for dim, (current, ceiling) in budget_space.items():
        lines.append(f"- {dim}: current {current}, ceiling {ceiling}")
    if prior_denials:
        lines += ["", "PREVIOUSLY DENIED (you may re-argue with a stronger rationale or drop it):"]
        for d in prior_denials:
            lines.append(f"- {d.request.target}:{d.request.value} — {d.reason}")
    return "\n".join(lines)


def _parse_requests(
    data: dict, contract: Contract
) -> list[AmendmentRequest]:
    grant_space = _role_grant_space(contract)
    budget_space = _budget_space(contract)
    requests: list[AmendmentRequest] = []
    for raw in (data.get("requests") or [])[:_MAX_REQUESTS]:
        if not isinstance(raw, dict):
            continue
        field = str(raw.get("field", "agent_role_tool"))
        target = str(raw.get("target", ""))
        rationale = str(raw.get("rationale", ""))
        requester = str(raw.get("requester") or target)
        if field == "budget":
            if target not in budget_space:
                continue
            try:
                value: str | int = int(raw.get("value"))
            except (TypeError, ValueError):
                continue
            requests.append(AmendmentRequest(requester, "budget", target, value, rationale))
        else:
            value = str(raw.get("value", ""))
            # Only accept tool grants that fall inside the legal per-role grant space.
            if value not in grant_space.get(target, []):
                continue
            requests.append(AmendmentRequest(requester, "agent_role_tool", target, value, rationale))
    return requests


def propose_amendments(
    view: dict,
    contract: Contract,
    client: QwenClient,
    router: ModelRouter,
    prior_denials: list[AmendmentDecision] | None = None,
    round_no: int = 1,
) -> list[AmendmentRequest]:
    """Negotiator: ask Qwen what extra safe tools / budget the team needs. Malformed reply -> no-op."""
    grant_space = _role_grant_space(contract)
    if not any(grant_space.values()) and not _budget_space(contract):
        return []
    messages = [
        {"role": "system", "content": NEGOTIATOR_PROMPT},
        {"role": "user", "content": _proposal_context(view, contract, prior_denials or [], round_no)},
    ]
    try:
        completion = client.complete(messages, model=router.model_for("reasoning"), json_mode=True)
        data = extract_json(completion.text)
    except Exception as exc:  # negotiation is best-effort: never fail the run, fall back to base contract
        logger.warning("negotiation_propose_failed", round=round_no, error=str(exc))
        return []
    return _parse_requests(data, contract)


def _arbiter_verdicts(
    requests: list[AmendmentRequest], view: dict, client: QwenClient, router: ModelRouter
) -> dict[str, dict]:
    """One LLM call ruling on the safe-space requests. Keyed by 'field:target:value'. Failure -> deny."""
    listing = "\n".join(
        f"- id={_req_id(r)} | who={r.requester} | ask={r.field} {r.target}={r.value} | why={r.rationale}"
        for r in requests
    )
    messages = [
        {"role": "system", "content": ARBITER_PROMPT},
        {
            "role": "user",
            "content": (
                f"Incident: {view.get('title', '')} on {view.get('service', '')}.\n"
                f"Requests:\n{listing}\n\n"
                'Reply JSON: {"decisions":[{"id":"<id>","granted":<bool>,"reason":"<short>"}]}'
            ),
        },
    ]
    try:
        completion = client.complete(messages, model=router.model_for("reasoning"), json_mode=True)
        data = extract_json(completion.text)
    except Exception as exc:  # arbiter failure -> grant nothing (fail closed)
        logger.warning("negotiation_arbiter_failed", error=str(exc))
        return {}
    return {str(raw["id"]): raw for raw in data.get("decisions") or [] if isinstance(raw, dict) and raw.get("id")}


def arbitrate(
    requests: list[AmendmentRequest],
    contract: Contract,
    view: dict,
    client: QwenClient,
    router: ModelRouter,
    original: Contract | None = None,
) -> list[AmendmentDecision]:
    safe = [r for r in requests if _safety_floor(r, contract, original) is None]
    verdicts = _arbiter_verdicts(safe, view, client, router) if safe else {}
    decisions: list[AmendmentDecision] = []
    for req in requests:
        floor = _safety_floor(req, contract, original)
        if floor is not None:
            decisions.append(AmendmentDecision(req, False, floor, "safety_floor"))
            continue
        v = verdicts.get(_req_id(req)) or {}
        granted = bool(v.get("granted", False))
        reason = str(v.get("reason") or ("fits the incident" if granted else "not justified by the arbiter"))
        decisions.append(AmendmentDecision(req, granted, reason, "arbiter_llm"))
    return decisions


def apply_amendments(contract: Contract, decisions: list[AmendmentDecision]) -> Contract:
    """Fold granted decisions into a new, re-validated Contract. Invalid result -> discard, return base."""
    granted = [d.request for d in decisions if d.granted]
    if not granted:
        return contract

    allowed = list(contract.allowed_tools)
    roles = dict(contract.agent_roles)
    budget_updates: dict[str, int] = {}
    for req in granted:
        if req.field == "budget":
            budget_updates[req.target] = int(req.value)
            continue
        if req.value not in allowed:
            allowed.append(req.value)
        role = roles.get(req.target)
        if role is not None and req.value not in role.allowed_tools:
            roles[req.target] = role.model_copy(
                update={"allowed_tools": [*role.allowed_tools, req.value]}
            )

    updates: dict = {"allowed_tools": allowed, "agent_roles": roles}
    if budget_updates:
        updates["budget"] = contract.budget.model_copy(update=budget_updates)

    amended = contract.model_copy(update=updates)
    try:
        assert_valid(amended)
    except ContractValidationError as exc:
        logger.warning("negotiation_amendment_invalid", incident=contract.incident_id, error=str(exc))
        return contract
    return amended


def _req_id(r: AmendmentRequest) -> str:
    return f"{r.field}:{r.target}:{r.value}"


def _req_dict(r: AmendmentRequest) -> dict:
    return {
        "requester": r.requester,
        "field": r.field,
        "target": r.target,
        "value": r.value,
        "rationale": r.rationale,
    }


def _decision_dict(d: AmendmentDecision, round_no: int) -> dict:
    return {
        "requester": d.request.requester,
        "field": d.request.field,
        "target": d.request.target,
        "value": d.request.value,
        "reason": d.reason,
        "decided_by": d.decided_by,
        "round": round_no,
    }


def negotiate(
    contract: Contract, view: dict, client: QwenClient, router: ModelRouter, emit: EmitFn
) -> NegotiationOutcome:
    """Run up to two negotiation rounds and return the (possibly amended) final contract + transcript."""
    working = contract
    all_decisions: list[AmendmentDecision] = []
    prior_denials: list[AmendmentDecision] = []
    rounds_run = 0

    for round_no in range(1, _MAX_ROUNDS + 1):
        requests = propose_amendments(view, working, client, router, prior_denials, round_no)
        if not requests:
            break
        rounds_run = round_no
        emit(
            "contract_proposal",
            "negotiator",
            {"round": round_no, "requests": [_req_dict(r) for r in requests]},
        )
        # `working` carries granted tools forward; budget ceilings anchor to the ORIGINAL contract so
        # raises cannot ratchet across rounds.
        decisions = arbitrate(requests, working, view, client, router, original=contract)
        for d in decisions:
            emit(
                "amendment_granted" if d.granted else "amendment_denied",
                "arbiter",
                _decision_dict(d, round_no),
            )
        working = apply_amendments(working, decisions)
        all_decisions.extend(decisions)
        prior_denials = [d for d in decisions if not d.granted]
        if not prior_denials:
            break

    applied = sum(1 for d in all_decisions if d.granted)
    if all_decisions:
        summary = f"{applied} granted, {len(all_decisions) - applied} denied across {rounds_run} round(s)"
    else:
        summary = "no amendments proposed; contract unchanged"
    emit("contract_amended", None, {"amendments_applied": applied, "summary": summary})
    return NegotiationOutcome(decisions=tuple(all_decisions), final_contract=working)
