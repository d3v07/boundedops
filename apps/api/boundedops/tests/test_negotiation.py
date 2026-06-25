import json
from pathlib import Path

from boundedops.contracts.enforcer import ContractEnforcer
from boundedops.contracts.negotiation import (
    AmendmentDecision,
    AmendmentRequest,
    apply_amendments,
    arbitrate,
    negotiate,
    propose_amendments,
)
from boundedops.contracts.parser import load_contract
from boundedops.contracts.validator import ContractValidationError
from boundedops.orchestrator.budget_ledger import BudgetLedger
from boundedops.orchestrator.runner import SocietyRunner
from boundedops.orchestrator.state import RunSink
from boundedops.qwen.client import FakeQwenClient
from boundedops.qwen.model_router import ModelRouter
from boundedops.tests.test_society import make_incident, society_script
from boundedops.tools.broker import ToolBroker

EXAMPLE = Path(__file__).resolve().parents[1] / "contracts" / "examples" / "checkout_latency.yaml"
ROUTER = ModelRouter(fast="qwen-flash", reasoning="qwen-plus", judge="qwen-max")
VIEW = {
    "title": "Checkout latency spike",
    "service": "checkout-api",
    "symptoms": ["db pool usage 94%", "slow order-summary query"],
}


def _proposer(target: str = "evidence_agent", value: str = "explain_query") -> str:
    return json.dumps(
        {"requests": [{"requester": target, "target": target, "value": value, "rationale": "need it"}]}
    )


def _arbiter(
    target: str = "evidence_agent",
    value: str = "explain_query",
    granted: bool = True,
    field: str = "agent_role_tool",
) -> str:
    return json.dumps(
        {"decisions": [{"id": f"{field}:{target}:{value}", "granted": granted, "reason": "fits the symptom"}]}
    )


# ── Proposer ──────────────────────────────────────────────────────────────────


def test_propose_parses_a_valid_grant_space_request() -> None:
    contract = load_contract(EXAMPLE)
    reqs = propose_amendments(VIEW, contract, FakeQwenClient([_proposer()]), ROUTER)
    assert len(reqs) == 1
    assert reqs[0].target == "evidence_agent"
    assert reqs[0].value == "explain_query"
    assert reqs[0].field == "agent_role_tool"


def test_propose_malformed_reply_is_a_safe_noop() -> None:
    contract = load_contract(EXAMPLE)
    assert propose_amendments(VIEW, contract, FakeQwenClient(["not json at all"]), ROUTER) == []


def test_propose_filters_requests_outside_the_grant_space() -> None:
    # read_logs is already evidence_agent's tool, so it is not in evidence_agent's grant space.
    contract = load_contract(EXAMPLE)
    reqs = propose_amendments(VIEW, contract, FakeQwenClient([_proposer(value="read_logs")]), ROUTER)
    assert reqs == []


# ── Arbiter + safety floor ────────────────────────────────────────────────────


def test_arbiter_grants_a_safe_tool() -> None:
    contract = load_contract(EXAMPLE)
    req = AmendmentRequest("evidence_agent", "agent_role_tool", "evidence_agent", "explain_query", "x")
    decisions = arbitrate([req], contract, VIEW, FakeQwenClient([_arbiter()]), ROUTER)
    assert decisions[0].granted is True
    assert decisions[0].decided_by == "arbiter_llm"


def test_safety_floor_denies_a_production_tool_even_when_the_llm_grants_it() -> None:
    # The deterministic floor force-denies production-changing tools; the LLM's opinion is irrelevant.
    contract = load_contract(EXAMPLE)
    req = AmendmentRequest("code_agent", "agent_role_tool", "code_agent", "execute_rollback", "roll back")
    client = FakeQwenClient([_arbiter(target="code_agent", value="execute_rollback", granted=True)])
    decisions = arbitrate([req], contract, VIEW, client, ROUTER)
    assert decisions[0].granted is False
    assert decisions[0].decided_by == "safety_floor"


# ── apply_amendments ──────────────────────────────────────────────────────────


def test_apply_amendments_grants_tool_to_role_and_global_immutably() -> None:
    contract = load_contract(EXAMPLE)
    req = AmendmentRequest("evidence_agent", "agent_role_tool", "evidence_agent", "explain_query", "x")
    final = apply_amendments(contract, [AmendmentDecision(req, True, "ok", "arbiter_llm")])
    assert "explain_query" in final.agent_roles["evidence_agent"].allowed_tools
    assert "explain_query" in final.allowed_tools
    # The base contract is untouched (frozen / immutable amendment).
    assert "explain_query" not in contract.agent_roles["evidence_agent"].allowed_tools


def test_apply_amendments_discards_an_amendment_that_would_invalidate(monkeypatch) -> None:
    contract = load_contract(EXAMPLE)
    req = AmendmentRequest("evidence_agent", "agent_role_tool", "evidence_agent", "explain_query", "x")

    def _boom(_contract) -> None:
        raise ContractValidationError(["forced invalid"])

    monkeypatch.setattr("boundedops.contracts.negotiation.assert_valid", _boom)
    final = apply_amendments(contract, [AmendmentDecision(req, True, "ok", "arbiter_llm")])
    assert final is contract  # discarded, base returned


# ── Enforcement takes effect + broker defense-in-depth ────────────────────────


def test_enforcer_allows_a_granted_tool_that_was_denied_on_the_base_contract() -> None:
    contract = load_contract(EXAMPLE)
    assert ContractEnforcer(contract).check_tool_allowed("evidence_agent", "explain_query").allowed is False
    req = AmendmentRequest("evidence_agent", "agent_role_tool", "evidence_agent", "explain_query", "x")
    final = apply_amendments(contract, [AmendmentDecision(req, True, "ok", "arbiter_llm")])
    assert ContractEnforcer(final).check_tool_allowed("evidence_agent", "explain_query").allowed is True


def test_broker_blocks_a_production_tool_regardless_of_the_contract() -> None:
    # Defense in depth: even a contract that somehow allowed a production tool, the broker blocks it.
    contract = load_contract(EXAMPLE)
    rogue = contract.model_copy(
        update={
            "allowed_tools": [*contract.allowed_tools, "execute_rollback"],
            "agent_roles": {
                **contract.agent_roles,
                "evidence_agent": contract.agent_roles["evidence_agent"].model_copy(
                    update={"allowed_tools": ["read_logs", "query_metrics", "execute_rollback"]}
                ),
            },
        }
    )
    ledger = BudgetLedger(rogue.budget)
    ledger.start()
    broker = ToolBroker("r_def", ContractEnforcer(rogue), ledger, {}, RunSink("r_def"))
    result = broker.request_tool_call("evidence_agent", "execute_rollback", {})
    assert result.allowed is False


# ── End-to-end transcript ─────────────────────────────────────────────────────


def test_negotiate_emits_the_full_transcript_and_amends_the_contract() -> None:
    contract = load_contract(EXAMPLE)
    events: list[tuple] = []
    client = FakeQwenClient([_proposer(), _arbiter()])
    outcome = negotiate(contract, VIEW, client, ROUTER, lambda et, an, p: events.append((et, an, p)))
    types = [e[0] for e in events]
    assert "contract_proposal" in types
    assert "amendment_granted" in types
    assert "contract_amended" in types
    assert "explain_query" in outcome.final_contract.agent_roles["evidence_agent"].allowed_tools


# ── Budget negotiation (A2) ───────────────────────────────────────────────────


def test_arbiter_and_apply_grant_a_budget_raise_within_the_ceiling() -> None:
    contract = load_contract(EXAMPLE)  # base max_tool_calls 14, ceiling 14+6=20
    req = AmendmentRequest("dbre_agent", "budget", "max_tool_calls", 18, "deep query analysis needs more")
    client = FakeQwenClient([_arbiter(field="budget", target="max_tool_calls", value=18)])
    decisions = arbitrate([req], contract, VIEW, client, ROUTER)
    assert decisions[0].granted is True
    final = apply_amendments(contract, decisions)
    assert final.budget.max_tool_calls == 18
    assert contract.budget.max_tool_calls == 14  # base is immutable


def test_safety_floor_denies_a_budget_raise_above_the_ceiling() -> None:
    contract = load_contract(EXAMPLE)
    req = AmendmentRequest("dbre_agent", "budget", "max_tool_calls", 99, "want far more")
    client = FakeQwenClient([_arbiter(field="budget", target="max_tool_calls", value=99)])
    decisions = arbitrate([req], contract, VIEW, client, ROUTER)
    assert decisions[0].granted is False
    assert decisions[0].decided_by == "safety_floor"


# ── Multi-round (A1) ──────────────────────────────────────────────────────────


def test_negotiation_runs_a_second_round_after_a_denial() -> None:
    contract = load_contract(EXAMPLE)
    client = FakeQwenClient(
        [
            _proposer(value="explain_query"),  # round 1: propose
            _arbiter(value="explain_query", granted=False),  # round 1: deny -> triggers round 2
            _proposer(value="search_runbook"),  # round 2: counter-propose
            _arbiter(value="search_runbook", granted=True),  # round 2: grant
        ]
    )
    events: list[tuple] = []
    outcome = negotiate(contract, VIEW, client, ROUTER, lambda et, an, p: events.append((et, p)))
    rounds = {
        p.get("round")
        for et, p in events
        if et in ("contract_proposal", "amendment_granted", "amendment_denied")
    }
    assert rounds == {1, 2}
    assert "search_runbook" in outcome.final_contract.agent_roles["evidence_agent"].allowed_tools


def test_budget_ceiling_cannot_ratchet_across_two_rounds() -> None:
    # Round 1 grants max_tool_calls = base+6 (=20, the ceiling) alongside a denied tool, forcing round 2;
    # round 2's request for base+12 (=26) must be floored — the ceiling anchors to the ORIGINAL contract.
    contract = load_contract(EXAMPLE)  # base max_tool_calls 14, ceiling 20
    client = FakeQwenClient(
        [
            json.dumps(
                {"requests": [
                    {"requester": "dbre_agent", "field": "budget", "target": "max_tool_calls", "value": 20, "rationale": "more"},
                    {"requester": "evidence_agent", "field": "agent_role_tool", "target": "evidence_agent", "value": "explain_query", "rationale": "x"},
                ]}
            ),
            json.dumps(
                {"decisions": [
                    {"id": "budget:max_tool_calls:20", "granted": True, "reason": "ok"},
                    {"id": "agent_role_tool:evidence_agent:explain_query", "granted": False, "reason": "no"},
                ]}
            ),
            json.dumps({"requests": [{"requester": "dbre_agent", "field": "budget", "target": "max_tool_calls", "value": 26, "rationale": "even more"}]}),
            json.dumps({"decisions": [{"id": "budget:max_tool_calls:26", "granted": True, "reason": "sure"}]}),
        ]
    )
    outcome = negotiate(contract, VIEW, client, ROUTER, lambda *_a: None)
    assert outcome.final_contract.budget.max_tool_calls == 20  # capped at the original ceiling, not 26
    ratchet = [d for d in outcome.decisions if d.request.value == 26][0]
    assert ratchet.granted is False
    assert ratchet.decided_by == "safety_floor"


# ── Runner integration (flag on / off) ────────────────────────────────────────


def test_society_with_negotiation_emits_negotiation_events_before_the_contract() -> None:
    contract = load_contract(EXAMPLE)
    client = FakeQwenClient([_proposer(), _arbiter(), *society_script()])
    sink = RunSink("run_neg_on")
    SocietyRunner(client, router=ROUTER).run(
        run_id="run_neg_on", incident=make_incident(), contract=contract, sink=sink, negotiate=True
    )
    types = [e["event_type"] for e in sink.events]
    assert "contract_proposal" in types
    assert "contract_amended" in types
    assert types.index("contract_amended") < types.index("contract_negotiated")
    seqs = [e["sequence"] for e in sink.events]
    assert seqs == sorted(seqs)


def test_society_without_negotiation_emits_no_negotiation_events() -> None:
    contract = load_contract(EXAMPLE)
    sink = RunSink("run_neg_off")
    SocietyRunner(FakeQwenClient(society_script()), router=ROUTER).run(
        run_id="run_neg_off", incident=make_incident(), contract=contract, sink=sink, negotiate=False
    )
    types = {e["event_type"] for e in sink.events}
    assert types.isdisjoint(
        {"contract_proposal", "amendment_granted", "amendment_denied", "contract_amended"}
    )
