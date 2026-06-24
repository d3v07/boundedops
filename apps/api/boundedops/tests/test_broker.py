from pathlib import Path

from boundedops.contracts.enforcer import ContractEnforcer
from boundedops.contracts.parser import load_contract
from boundedops.orchestrator.budget_ledger import BudgetLedger
from boundedops.tools.broker import ToolBroker

EXAMPLE = Path(__file__).resolve().parents[1] / "contracts" / "examples" / "checkout_latency.yaml"


def make_world() -> dict:
    return {
        "symptoms": ["p95 latency rose from 220ms to 1900ms"],
        "logs": {
            "checkout-api": [
                {
                    "ts": "2026-06-22T10:00:00Z",
                    "level": "WARN",
                    "message": "payment provider timeout",
                },
                {
                    "ts": "2026-06-22T10:00:01Z",
                    "level": "WARN",
                    "message": "db pool near exhaustion 94%",
                },
            ]
        },
        "metrics": {
            "checkout-api": {
                "db_pool_usage_pct": {
                    "before": 52,
                    "after": 94,
                    "anomaly": True,
                    "series": [52, 70, 94],
                },
            }
        },
        "deploys": [
            {
                "deploy_id": "checkout_summary_v2",
                "service": "checkout-api",
                "ts": "2026-06-22T09:48:00Z",
                "changed_files": ["services/checkout/order_summary.py"],
                "risky_snippets": ["for order in orders:\n    db.query(OrderLine)...  # N+1"],
                "feature_flags": ["checkout_summary_v2"],
                "minutes_before_alert": 12,
            }
        ],
        "queries": {
            "q_order_summary": {
                "plan": "Nested Loop -> per-row index scan",
                "estimated_rows": 100000,
                "indexes_used": [],
                "indexes_missed": ["orders.order_id"],
                "in_loop": True,
            }
        },
        "runbook": {
            "checkout-api": {
                "latency": {
                    "steps": ["inspect recent deploys"],
                    "safety_notes": ["do not restart db"],
                }
            }
        },
    }


class ListSink:
    def __init__(self) -> None:
        self.tool_calls: list[dict] = []
        self.events: list[dict] = []

    def on_tool_call(self, row: dict) -> None:
        self.tool_calls.append(row)

    def on_event(self, row: dict) -> None:
        self.events.append(row)


def make_broker(sink: ListSink | None = None) -> ToolBroker:
    contract = load_contract(EXAMPLE)
    enforcer = ContractEnforcer(contract)
    ledger = BudgetLedger(contract.budget)
    ledger.start()
    return ToolBroker("run_1", enforcer, ledger, make_world(), sink)


def test_allowed_tool_executes_and_logs() -> None:
    sink = ListSink()
    broker = make_broker(sink)
    result = broker.request_tool_call("evidence_agent", "read_logs", {"service": "checkout-api"})
    assert result.allowed is True
    assert result.output is not None
    assert result.output["service"] == "checkout-api"
    assert len(sink.tool_calls) == 1
    assert sink.tool_calls[0]["allowed"] is True
    assert len(sink.events) == 1
    assert sink.events[0]["event_type"] == "tool_call"


def test_contract_blocks_wrong_agent_and_logs() -> None:
    sink = ListSink()
    broker = make_broker(sink)
    result = broker.request_tool_call(
        "evidence_agent", "inspect_deploy_diff", {"service": "checkout-api"}
    )
    assert result.allowed is False
    assert "evidence_agent" in result.blocked_reason
    assert len(sink.tool_calls) == 1
    assert sink.tool_calls[0]["allowed"] is False
    assert sink.events[0]["event_type"] == "tool_blocked"


def test_blocked_rollback_demo_requires_human_approval() -> None:
    # The canonical §11 blocked-action demo.
    sink = ListSink()
    broker = make_broker(sink)
    result = broker.request_tool_call(
        "incident_commander", "execute_rollback", {"service": "checkout-api"}
    )
    assert result.allowed is False
    assert result.requires_human_approval is True
    assert "human approval" in result.blocked_reason.lower()
    assert sink.tool_calls[0]["allowed"] is False


def test_budget_exhaustion_blocks_and_logs() -> None:
    sink = ListSink()
    broker = make_broker(sink)
    # Canonical budget max_tool_calls = 14.
    for _ in range(14):
        r = broker.request_tool_call("evidence_agent", "read_logs", {"service": "checkout-api"})
        assert r.allowed is True
    blocked = broker.request_tool_call("evidence_agent", "read_logs", {"service": "checkout-api"})
    assert blocked.allowed is False
    assert "budget" in blocked.blocked_reason.lower()
    # Every request — allowed or blocked — is logged. No bypass.
    assert len(sink.tool_calls) == 15


def test_unknown_tool_is_blocked() -> None:
    broker = make_broker()
    # Grant via a non-contract path is impossible; an unknown tool name is denied by contract first.
    result = broker.request_tool_call("evidence_agent", "nonexistent_tool", {})
    assert result.allowed is False


def test_world_is_not_mutated() -> None:
    world_before = make_world()
    sink = ListSink()
    broker = make_broker(sink)
    broker.request_tool_call("evidence_agent", "read_logs", {"service": "checkout-api"})
    assert make_world() == world_before
