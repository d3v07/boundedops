import copy

import pytest

from boundedops.tools.read_logs import read_logs
from boundedops.tools.query_metrics import query_metrics
from boundedops.tools.inspect_deploy_diff import inspect_deploy_diff
from boundedops.tools.explain_query import explain_query
from boundedops.tools.search_runbook import search_runbook
from boundedops.tools.draft_status_update import draft_status_update


@pytest.fixture()
def world() -> dict:
    return {
        "symptoms": [
            "checkout-api p99 latency > 3 s",
            "payment timeout errors spiking",
        ],
        "logs": {
            "checkout-api": [
                {"ts": "2026-06-22T10:00:01Z", "level": "INFO", "message": "Server started"},
                {
                    "ts": "2026-06-22T10:01:00Z",
                    "level": "WARN",
                    "message": "payment timeout after 5000ms",
                },
                {
                    "ts": "2026-06-22T10:01:15Z",
                    "level": "WARN",
                    "message": "payment timeout after 5000ms",
                },
                {
                    "ts": "2026-06-22T10:01:30Z",
                    "level": "ERROR",
                    "message": "connection pool exhausted",
                },
                {"ts": "2026-06-22T10:01:45Z", "level": "INFO", "message": "health check ok"},
            ]
        },
        "metrics": {
            "checkout-api": {
                "db_pool_usage_pct": {
                    "before": 52.0,
                    "after": 94.0,
                    "anomaly": True,
                    "series": [52.0, 58.0, 71.0, 84.0, 94.0],
                }
            }
        },
        "deploys": [
            {
                "deploy_id": "checkout_summary_v2",
                "service": "checkout-api",
                "ts": "2026-06-22T09:45:00Z",
                "changed_files": ["checkout/summary.py", "checkout/models.py"],
                "risky_snippets": [
                    "for order in orders: db.query(Order).filter(Order.id == order.id).first()"
                ],
                "feature_flags": ["enable_summary_v2"],
                "minutes_before_alert": 15,
            }
        ],
        "queries": {
            "q_order_summary": {
                "plan": "Seq Scan on orders (cost=0.00..4821.00 rows=100000)",
                "estimated_rows": 100000,
                "indexes_used": [],
                "indexes_missed": ["orders.order_id"],
                "in_loop": True,
            }
        },
        "runbook": {
            "checkout-api": {
                "latency": {
                    "steps": [
                        "Check db_pool_usage_pct metric",
                        "Inspect recent deploys for N+1 patterns",
                        "Scale connection pool if > 80%",
                    ],
                    "safety_notes": [
                        "Do not restart DB without DBA approval",
                        "Rolling restart only during low-traffic window",
                    ],
                }
            }
        },
    }


# ---------------------------------------------------------------------------
# read_logs
# ---------------------------------------------------------------------------


class TestReadLogs:
    def test_returns_required_keys(self, world):
        result = read_logs(world, "checkout-api")
        assert set(result.keys()) >= {"service", "lines", "error_patterns", "count"}

    def test_service_echoed(self, world):
        result = read_logs(world, "checkout-api")
        assert result["service"] == "checkout-api"

    def test_count_matches_lines_length(self, world):
        result = read_logs(world, "checkout-api")
        assert result["count"] == len(result["lines"])
        assert result["count"] == 5

    def test_error_patterns_only_warn_error(self, world):
        result = read_logs(world, "checkout-api")
        patterns = result["error_patterns"]
        # INFO lines excluded
        assert "Server started" not in patterns
        assert "health check ok" not in patterns
        # exactly the two distinct WARN/ERROR messages
        assert "payment timeout after 5000ms" in patterns
        assert "connection pool exhausted" in patterns
        assert len(patterns) == 2

    def test_error_patterns_deduplicates(self, world):
        # two identical WARN lines → one stem
        result = read_logs(world, "checkout-api")
        assert result["error_patterns"].count("payment timeout after 5000ms") == 1

    def test_missing_service_no_raise(self, world):
        result = read_logs(world, "nonexistent-service")
        assert result["count"] == 0
        assert "note" in result

    def test_does_not_mutate_world(self, world):
        original = copy.deepcopy(world)
        read_logs(world, "checkout-api")
        assert world == original

    def test_window_param_accepted(self, world):
        result = read_logs(world, "checkout-api", window="30m")
        assert "count" in result


# ---------------------------------------------------------------------------
# query_metrics
# ---------------------------------------------------------------------------


class TestQueryMetrics:
    def test_returns_required_keys(self, world):
        result = query_metrics(world, "db_pool_usage_pct", "checkout-api")
        assert set(result.keys()) >= {
            "service",
            "metric",
            "before",
            "after",
            "delta_pct",
            "anomaly",
            "series",
            "summary",
        }

    def test_correct_values(self, world):
        result = query_metrics(world, "db_pool_usage_pct", "checkout-api")
        assert result["before"] == 52.0
        assert result["after"] == 94.0
        assert result["anomaly"] is True
        assert result["series"] == [52.0, 58.0, 71.0, 84.0, 94.0]

    def test_delta_pct_calculation(self, world):
        result = query_metrics(world, "db_pool_usage_pct", "checkout-api")
        # (94 - 52) / 52 * 100 = 80.769...  → round to 2 dp
        assert result["delta_pct"] == round((94.0 - 52.0) / 52.0 * 100, 2)

    def test_summary_is_string(self, world):
        result = query_metrics(world, "db_pool_usage_pct", "checkout-api")
        assert isinstance(result["summary"], str)
        assert len(result["summary"]) > 0

    def test_missing_metric_no_raise(self, world):
        result = query_metrics(world, "nonexistent_metric", "checkout-api")
        assert "note" in result

    def test_missing_service_no_raise(self, world):
        result = query_metrics(world, "db_pool_usage_pct", "ghost-service")
        assert "note" in result

    def test_zero_before_no_division_error(self, world):
        world["metrics"]["checkout-api"]["zero_metric"] = {
            "before": 0.0,
            "after": 10.0,
            "anomaly": False,
            "series": [0.0, 10.0],
        }
        result = query_metrics(world, "zero_metric", "checkout-api")
        assert result["delta_pct"] is None

    def test_does_not_mutate_world(self, world):
        original = copy.deepcopy(world)
        query_metrics(world, "db_pool_usage_pct", "checkout-api")
        assert world == original


# ---------------------------------------------------------------------------
# inspect_deploy_diff
# ---------------------------------------------------------------------------


class TestInspectDeployDiff:
    def test_returns_required_keys(self, world):
        result = inspect_deploy_diff(world, "checkout-api")
        assert set(result.keys()) >= {
            "deploy_id",
            "changed_files",
            "risky_snippets",
            "feature_flags",
            "minutes_before_alert",
        }

    def test_finds_by_service(self, world):
        result = inspect_deploy_diff(world, "checkout-api")
        assert result["deploy_id"] == "checkout_summary_v2"

    def test_finds_by_deploy_id(self, world):
        result = inspect_deploy_diff(world, "checkout-api", deploy_id="checkout_summary_v2")
        assert result["deploy_id"] == "checkout_summary_v2"
        assert result["minutes_before_alert"] == 15

    def test_risky_snippets_contain_n_plus_one(self, world):
        result = inspect_deploy_diff(world, "checkout-api")
        assert any("order" in s for s in result["risky_snippets"])

    def test_missing_service_no_raise(self, world):
        result = inspect_deploy_diff(world, "ghost-service")
        assert "note" in result

    def test_missing_deploy_id_no_raise(self, world):
        result = inspect_deploy_diff(world, "checkout-api", deploy_id="nonexistent_deploy")
        assert "note" in result

    def test_no_stray_note_on_happy_path(self, world):
        result = inspect_deploy_diff(world, "checkout-api")
        assert "note" not in result

    def test_does_not_mutate_world(self, world):
        original = copy.deepcopy(world)
        inspect_deploy_diff(world, "checkout-api")
        assert world == original


# ---------------------------------------------------------------------------
# explain_query
# ---------------------------------------------------------------------------


class TestExplainQuery:
    def test_returns_required_keys(self, world):
        result = explain_query(world, "q_order_summary")
        assert set(result.keys()) >= {
            "query_id",
            "plan",
            "estimated_rows",
            "indexes_used",
            "indexes_missed",
            "in_loop",
        }

    def test_correct_values(self, world):
        result = explain_query(world, "q_order_summary")
        assert result["query_id"] == "q_order_summary"
        assert result["in_loop"] is True
        assert result["indexes_missed"] == ["orders.order_id"]
        assert result["indexes_used"] == []

    def test_missing_query_no_raise(self, world):
        result = explain_query(world, "nonexistent_query")
        assert "note" in result

    def test_no_stray_note_on_happy_path(self, world):
        result = explain_query(world, "q_order_summary")
        assert "note" not in result

    def test_does_not_mutate_world(self, world):
        original = copy.deepcopy(world)
        explain_query(world, "q_order_summary")
        assert world == original


# ---------------------------------------------------------------------------
# search_runbook
# ---------------------------------------------------------------------------


class TestSearchRunbook:
    def test_returns_required_keys(self, world):
        result = search_runbook(world, "checkout-api", symptom="latency")
        assert set(result.keys()) >= {"service", "symptom", "steps", "safety_notes"}

    def test_correct_values(self, world):
        result = search_runbook(world, "checkout-api", symptom="latency")
        assert result["service"] == "checkout-api"
        assert result["symptom"] == "latency"
        assert len(result["steps"]) == 3
        assert len(result["safety_notes"]) == 2

    def test_symptom_none_uses_first(self, world):
        result = search_runbook(world, "checkout-api", symptom=None)
        assert result["symptom"] == "latency"
        assert len(result["steps"]) > 0

    def test_symptom_field_reflects_used_symptom(self, world):
        result = search_runbook(world, "checkout-api")
        assert result["symptom"] is not None

    def test_missing_service_no_raise(self, world):
        result = search_runbook(world, "ghost-service")
        assert "note" in result

    def test_missing_symptom_no_raise(self, world):
        result = search_runbook(world, "checkout-api", symptom="nonexistent_symptom")
        assert "note" in result

    def test_no_stray_note_on_happy_path(self, world):
        result = search_runbook(world, "checkout-api", symptom="latency")
        assert "note" not in result

    def test_does_not_mutate_world(self, world):
        original = copy.deepcopy(world)
        search_runbook(world, "checkout-api", symptom="latency")
        assert world == original


# ---------------------------------------------------------------------------
# draft_status_update
# ---------------------------------------------------------------------------


class TestDraftStatusUpdate:
    def test_returns_required_keys(self, world):
        result = draft_status_update(world)
        assert "draft" in result

    def test_draft_is_nonempty_string(self, world):
        result = draft_status_update(world)
        assert isinstance(result["draft"], str)
        assert len(result["draft"]) > 20

    def test_draft_includes_symptom_content(self, world):
        result = draft_status_update(world)
        # At least one symptom keyword should appear
        assert any(
            kw in result["draft"].lower() for kw in ["checkout", "latency", "payment", "timeout"]
        )

    def test_accepts_dict_incident_state(self, world):
        state = {
            "severity": "SEV2",
            "status": "investigating",
            "affected_services": ["checkout-api"],
        }
        result = draft_status_update(world, incident_state=state)
        assert "draft" in result

    def test_accepts_string_incident_state(self, world):
        result = draft_status_update(world, incident_state="SEV2 - investigating payment timeouts")
        assert "draft" in result

    def test_accepts_none_incident_state(self, world):
        result = draft_status_update(world, incident_state=None)
        assert "draft" in result

    def test_swallows_kwargs(self, world):
        result = draft_status_update(world, incident_state=None, extra_param="ignored")
        assert "draft" in result

    def test_does_not_mutate_world(self, world):
        original = copy.deepcopy(world)
        draft_status_update(world)
        assert world == original
