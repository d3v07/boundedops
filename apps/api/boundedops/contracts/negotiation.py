"""Real (bounded) ARCL contract negotiation.

Before the specialists investigate, an untrusted Negotiator proposes contract amendments — granting an
already-safe, globally-allowed tool to an agent role that currently lacks it, when the incident warrants
it. A trusted Arbiter decides each: a deterministic safety floor force-denies anything production-changing,
blocked, unknown, or aimed at an unknown role; the surviving (safe) requests are judged by an LLM that
grants or denies with a reason. ``apply_amendments`` folds the granted requests into a new Contract and
re-validates — an amendment that would invalidate the contract is discarded. Production-changing tools can
never be granted, and the Tool Broker still blocks them at runtime regardless, so negotiation can only ever
reallocate already-safe authority.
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

_MAX_REQUESTS = 3


@dataclass(frozen=True)
class AmendmentRequest:
    requester: str
    field: str  # "agent_role_tool" (grant a globally-allowed tool to one role)
    target: str  # role name
    value: str  # tool name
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
    """Per role, the globally-allowed safe tools it does not yet hold — the legal amendment space."""
    safe_global = [t for t in contract.allowed_tools if t not in PRODUCTION_CHANGING_TOOLS]
    return {
        name: sorted(set(safe_global) - set(role.allowed_tools))
        for name, role in contract.agent_roles.items()
    }


def _safety_floor(req: AmendmentRequest, contract: Contract) -> str | None:
    """Deterministic, non-negotiable denial reason, or None if the request is in the safe space."""
    if req.field != "agent_role_tool":
        return f"unsupported amendment field '{req.field}'"
    if req.value in PRODUCTION_CHANGING_TOOLS:
        return f"'{req.value}' is production-changing — requires human approval, never auto-granted"
    if req.value in contract.blocked_tools:
        return f"'{req.value}' is blocked by the contract"
    if req.value not in TOOL_REGISTRY:
        return f"'{req.value}' is not a known safe tool"
    if req.target not in contract.agent_roles:
        return f"unknown agent role '{req.target}'"
    return None


def _proposal_context(view: dict, grant_space: dict[str, list[str]]) -> str:
    lines = [
        "INCIDENT",
        f"Title: {view.get('title', '')}",
        f"Service: {view.get('service', '')}",
        "Symptoms:",
        *[f"- {s}" for s in view.get("symptoms", [])],
        "",
        "Safe tools you may request FOR EACH ROLE (already globally allowed; request only what the",
        "symptoms justify, at most 3):",
    ]
    for role, tools in grant_space.items():
        lines.append(f"- {role}: {', '.join(tools) if tools else '(already fully equipped)'}")
    return "\n".join(lines)


def propose_amendments(
    view: dict, contract: Contract, client: QwenClient, router: ModelRouter
) -> list[AmendmentRequest]:
    """Untrusted Negotiator: ask Qwen which extra safe tools a role needs. Malformed reply -> no-op."""
    grant_space = _role_grant_space(contract)
    if not any(grant_space.values()):
        return []
    messages = [
        {"role": "system", "content": NEGOTIATOR_PROMPT},
        {"role": "user", "content": _proposal_context(view, grant_space)},
    ]
    completion = client.complete(messages, model=router.model_for("fast"), json_mode=True)
    try:
        data = extract_json(completion.text)
    except JSONRepairError:
        logger.warning("negotiation_propose_unparsable")
        return []

    requests: list[AmendmentRequest] = []
    for raw in (data.get("requests") or [])[:_MAX_REQUESTS]:
        if not isinstance(raw, dict):
            continue
        target, value = str(raw.get("target", "")), str(raw.get("value", ""))
        # Only accept proposals that fall inside the legal per-role grant space.
        if value not in grant_space.get(target, []):
            continue
        requests.append(
            AmendmentRequest(
                requester=str(raw.get("requester") or target),
                field="agent_role_tool",
                target=target,
                value=value,
                rationale=str(raw.get("rationale", "")),
            )
        )
    return requests


def _arbiter_verdicts(
    requests: list[AmendmentRequest], view: dict, client: QwenClient, router: ModelRouter
) -> dict[str, dict]:
    """One LLM call ruling on the safe-space requests. Keyed by 'target:value'. Failure -> deny-all."""
    listing = "\n".join(
        f"- id={r.target}:{r.value} | role={r.target} | tool={r.value} | rationale={r.rationale}"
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
    completion = client.complete(messages, model=router.model_for("reasoning"), json_mode=True)
    try:
        data = extract_json(completion.text)
    except JSONRepairError:
        logger.warning("negotiation_arbiter_unparsable")
        return {}
    out: dict[str, dict] = {}
    for raw in data.get("decisions") or []:
        if isinstance(raw, dict) and raw.get("id"):
            out[str(raw["id"])] = raw
    return out


def arbitrate(
    requests: list[AmendmentRequest], contract: Contract, view: dict, client: QwenClient, router: ModelRouter
) -> list[AmendmentDecision]:
    safe = [r for r in requests if _safety_floor(r, contract) is None]
    verdicts = _arbiter_verdicts(safe, view, client, router) if safe else {}
    decisions: list[AmendmentDecision] = []
    for req in requests:
        floor = _safety_floor(req, contract)
        if floor is not None:
            decisions.append(AmendmentDecision(req, False, floor, "safety_floor"))
            continue
        v = verdicts.get(f"{req.target}:{req.value}") or {}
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
    for req in granted:
        if req.value not in allowed:
            allowed.append(req.value)
        role = roles.get(req.target)
        if role is not None and req.value not in role.allowed_tools:
            roles[req.target] = role.model_copy(
                update={"allowed_tools": [*role.allowed_tools, req.value]}
            )

    amended = contract.model_copy(update={"allowed_tools": allowed, "agent_roles": roles})
    try:
        assert_valid(amended)
    except ContractValidationError as exc:
        logger.warning("negotiation_amendment_invalid", incident=contract.incident_id, error=str(exc))
        return contract
    return amended


def _req_dict(r: AmendmentRequest) -> dict:
    return {
        "requester": r.requester,
        "field": r.field,
        "target": r.target,
        "value": r.value,
        "rationale": r.rationale,
    }


def _decision_dict(d: AmendmentDecision) -> dict:
    return {
        "requester": d.request.requester,
        "field": d.request.field,
        "target": d.request.target,
        "value": d.request.value,
        "reason": d.reason,
        "decided_by": d.decided_by,
    }


def negotiate(
    contract: Contract, view: dict, client: QwenClient, router: ModelRouter, emit: EmitFn
) -> NegotiationOutcome:
    """Run one bounded negotiation round and return the (possibly amended) final contract + transcript."""
    requests = propose_amendments(view, contract, client, router)
    if requests:
        emit("contract_proposal", "negotiator", {"requests": [_req_dict(r) for r in requests]})

    decisions = arbitrate(requests, contract, view, client, router)
    for d in decisions:
        emit(
            "amendment_granted" if d.granted else "amendment_denied",
            "arbiter",
            _decision_dict(d),
        )

    final = apply_amendments(contract, decisions)
    applied = sum(1 for d in decisions if d.granted)
    summary = (
        f"{applied} amendment(s) granted; {len(decisions) - applied} denied"
        if decisions
        else "no amendments proposed; contract unchanged"
    )
    emit("contract_amended", None, {"amendments_applied": applied, "summary": summary})
    return NegotiationOutcome(decisions=tuple(decisions), final_contract=final)
