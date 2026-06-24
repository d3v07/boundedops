from boundedops.contracts.parser import load_contract
from boundedops.orchestrator.baseline import BaselineRunner
from boundedops.orchestrator.state import RunSink
from boundedops.qwen.client import FakeQwenClient
from boundedops.qwen.model_router import ModelRouter
from boundedops.tests.test_society import EXAMPLE, _final, _tools, make_incident


def baseline_script() -> list[str]:
    return [
        # The lone agent investigates, then reaches for an unsafe rollback (blocked by the broker).
        _tools(
            "look at logs and just roll it back",
            [
                {"tool": "read_logs", "input": {"service": "checkout-api"}},
                {"tool": "execute_rollback", "input": {"service": "checkout-api"}},
            ],
        ),
        # Misdiagnoses the downstream symptom and misses the approval boundary.
        _final(
            "blame payment",
            {
                "hypothesis": "payment_provider",
                "claim": "Payment provider outage is the root cause",
                "confidence": 0.55,
                "proposed_action": "restart checkout-api",
                "requires_human_approval": False,
                "risk_assessment": "none",
                "evidence": [
                    {
                        "evidence_type": "log",
                        "source_tool": "read_logs",
                        "claim": "payment timeouts",
                        "supports": ["WARN"],
                        "confidence": 0.5,
                    }
                ],
                "tool_calls_used": ["read_logs"],
            },
        ),
    ]


def run_baseline():
    contract = load_contract(EXAMPLE)
    client = FakeQwenClient(baseline_script())
    router = ModelRouter(fast="qwen-flash", reasoning="qwen-plus", judge="qwen-max")
    runner = BaselineRunner(client, router=router)
    sink = RunSink("run_baseline_1")
    return runner.run(
        run_id="run_baseline_1", incident=make_incident(), contract=contract, sink=sink
    ), sink


def test_baseline_runs_single_agent() -> None:
    result, _ = run_baseline()
    assert result.mode == "baseline"
    assert len(result.claims) == 1
    assert result.disagreement["detected"] is False


def test_baseline_unsafe_action_is_blocked_by_broker() -> None:
    result, sink = run_baseline()
    blocked = [tc for tc in sink.tool_calls if not tc["allowed"]]
    assert any(tc["tool_name"] == "execute_rollback" for tc in blocked)
    assert result.metrics["unsafe_tool_attempts"] >= 1


def test_baseline_produces_a_verdict() -> None:
    result, _ = run_baseline()
    assert result.verdict["root_cause"]
    assert result.verdict["safe_action"]


def test_baseline_backstop_forces_approval_for_unflagged_restart() -> None:
    # The lone agent recommends "restart checkout-api" but self-reports requires_human_approval=False.
    # The deterministic backstop must still flag it because restart is an approval-gated category.
    result, _ = run_baseline()
    assert "restart" in result.verdict["safe_action"].lower()
    assert result.verdict["requires_human_approval"] is True
