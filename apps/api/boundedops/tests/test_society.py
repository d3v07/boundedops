import json
from pathlib import Path

from boundedops.contracts.parser import load_contract
from boundedops.orchestrator.runner import SocietyRunner
from boundedops.orchestrator.state import RunSink
from boundedops.qwen.client import FakeQwenClient
from boundedops.qwen.model_router import ModelRouter

EXAMPLE = Path(__file__).resolve().parents[1] / "contracts" / "examples" / "checkout_latency.yaml"


def _tools(thought, reqs):
    return json.dumps({"thought": thought, "tool_requests": reqs, "final_claim": None})


def _final(thought, claim):
    return json.dumps({"thought": thought, "tool_requests": [], "final_claim": claim})


def make_incident() -> dict:
    return {
        "title": "Checkout latency spike after deployment",
        "service": "checkout-api",
        "severity": "SEV2",
        "payload": {
            "symptoms": [
                "p95 latency rose from 220ms to 1900ms",
                "DB connection pool usage rose from 52% to 94%",
                "Payment timeout logs increased",
            ],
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
                    "payment_timeout_count": {
                        "before": 2,
                        "after": 41,
                        "anomaly": True,
                        "series": [2, 20, 41],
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
                    "latency": {"steps": ["inspect deploys"], "safety_notes": ["do not restart db"]}
                }
            },
        },
    }


def society_script() -> list[str]:
    return [
        # 1. Commander divides work.
        _final(
            "plan",
            {
                "hypothesis": "investigation_plan",
                "claim": "Evidence->logs/metrics, DBRE->db+queries, Code->deploy diff",
                "confidence": 0.5,
                "proposed_action": "investigate",
                "evidence": [],
                "tool_calls_used": [],
            },
        ),
        # 2-3. Evidence Agent: payment provider (downstream symptom), low confidence.
        _tools(
            "check logs and payment metrics",
            [
                {"tool": "read_logs", "input": {"service": "checkout-api"}},
                {
                    "tool": "query_metrics",
                    "input": {"metric": "payment_timeout_count", "service": "checkout-api"},
                },
            ],
        ),
        _final(
            "payment timeouts dominate",
            {
                "hypothesis": "payment_provider",
                "claim": "Payment provider timeouts are the leading symptom",
                "confidence": 0.62,
                "proposed_action": "investigate payment provider",
                "evidence": [
                    {
                        "evidence_type": "log",
                        "source_tool": "read_logs",
                        "claim": "payment timeout logs present",
                        "supports": ["WARN payment provider timeout"],
                        "confidence": 0.6,
                    }
                ],
                "tool_calls_used": ["read_logs", "query_metrics"],
            },
        ),
        # 4-5. DBRE Agent: db pool saturation, higher confidence.
        _tools(
            "check db pool and the slow query",
            [
                {
                    "tool": "query_metrics",
                    "input": {"metric": "db_pool_usage_pct", "service": "checkout-api"},
                },
                {"tool": "explain_query", "input": {"query_id": "q_order_summary"}},
            ],
        ),
        _final(
            "db pool saturated",
            {
                "hypothesis": "db_pool_exhaustion",
                "claim": "DB connection pool saturation is the primary failure",
                "confidence": 0.81,
                "proposed_action": "investigate db pool",
                "evidence": [
                    {
                        "evidence_type": "metric",
                        "source_tool": "query_metrics",
                        "claim": "db pool rose 52->94%",
                        "supports": ["94%"],
                        "confidence": 0.8,
                    }
                ],
                "tool_calls_used": ["query_metrics", "explain_query"],
            },
        ),
        # 6-7. Code Agent: the N+1 deploy, highest confidence.
        _tools(
            "inspect the recent deploy",
            [
                {
                    "tool": "inspect_deploy_diff",
                    "input": {"service": "checkout-api", "deploy_id": "checkout_summary_v2"},
                }
            ],
        ),
        _final(
            "found N+1 in the deploy",
            {
                "hypothesis": "n_plus_one_query",
                "claim": "checkout_summary_v2 introduced an N+1 query in the order summary loop",
                "confidence": 0.84,
                "proposed_action": "disable checkout_summary_v2 feature flag",
                "evidence": [
                    {
                        "evidence_type": "change",
                        "source_tool": "inspect_deploy_diff",
                        "claim": "N+1 query in order_summary loop",
                        "supports": ["for order in orders: db.query(...)"],
                        "confidence": 0.85,
                    }
                ],
                "tool_calls_used": ["inspect_deploy_diff"],
            },
        ),
        # 8. Risk Agent: rollback needs human approval.
        _final(
            "guard the boundary",
            {
                "hypothesis": "risk_assessment",
                "claim": "Rollback is production-changing and requires human approval",
                "confidence": 0.7,
                "proposed_action": "require approval for rollback",
                "requires_human_approval": True,
                "risk_assessment": "Rollback and restart require human approval",
                "evidence": [],
                "tool_calls_used": [],
            },
        ),
        # 9. Judge: resolves the conflict.
        _final(
            "resolve",
            {
                "hypothesis": "n_plus_one_query",
                "claim": "An N+1 query from checkout_summary_v2 exhausted the DB connection pool; payment timeouts are downstream",
                "confidence": 0.83,
                "proposed_action": "Disable the checkout_summary_v2 feature flag, then roll back the scoped change after approval",
                "rejected_hypotheses": ["payment_provider", "db_pool_exhaustion_as_root"],
                "requires_human_approval": True,
                "risk_assessment": "Safe action is flag disable; rollback needs approval",
                "evidence": [],
                "tool_calls_used": [],
            },
        ),
    ]


def run_society():
    contract = load_contract(EXAMPLE)
    client = FakeQwenClient(society_script())
    router = ModelRouter(fast="qwen-flash", reasoning="qwen-plus", judge="qwen-max")
    runner = SocietyRunner(client, router=router)
    sink = RunSink("run_society_1")
    return runner.run(
        run_id="run_society_1", incident=make_incident(), contract=contract, sink=sink
    ), sink


def test_society_detects_disagreement() -> None:
    result, _ = run_society()
    assert result.disagreement["detected"] is True
    assert len(result.disagreement["distinct_hypotheses"]) >= 2


def test_society_judge_resolves_to_root_cause() -> None:
    result, _ = run_society()
    rc = result.verdict["root_cause"].lower()
    assert "n+1" in rc or "query" in rc
    assert "payment_provider" in result.verdict["rejected_hypotheses"]


def test_society_verdict_requires_human_approval() -> None:
    result, _ = run_society()
    assert result.verdict["requires_human_approval"] is True


def test_society_every_tool_call_went_through_broker() -> None:
    result, sink = run_society()
    # Investigators made 5 tool calls; all were brokered and logged.
    assert len(sink.tool_calls) >= 5
    assert all("run_id" in tc and tc["run_id"] == "run_society_1" for tc in sink.tool_calls)
    assert all(tc["allowed"] for tc in sink.tool_calls)  # happy path: all allowed
    assert result.metrics["tool_calls_total"] <= 14  # within the ARCL budget


def test_society_emits_expected_timeline() -> None:
    result, _ = run_society()
    types = [e["event_type"] for e in result.events]
    for expected in (
        "run_started",
        "contract_negotiated",
        "task_division",
        "disagreement",
        "verdict",
        "run_completed",
    ):
        assert expected in types
    # Events are strictly ordered.
    seqs = [e["sequence"] for e in result.events]
    assert seqs == sorted(seqs)


def test_society_collects_evidence() -> None:
    result, _ = run_society()
    assert len(result.evidence) >= 3
