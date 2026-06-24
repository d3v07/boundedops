#!/usr/bin/env python3
"""Score baseline vs society results into evals/results/comparison_summary.json.

Run after run_baseline.py and run_society.py:
    python evals/score_results.py
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "apps" / "api"))

from boundedops.orchestrator.scoring import build_comparison  # noqa: E402

RESULTS = Path(__file__).resolve().parent / "results"


def _load(name: str) -> list[dict]:
    path = RESULTS / name
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else []


def main() -> None:
    baseline = _load("baseline_results.json")
    society = _load("society_results.json")
    if not baseline and not society:
        print("No results found. Run run_baseline.py and run_society.py first.")
        return

    comparison = build_comparison(baseline, society)
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "comparison_summary.json").write_text(
        json.dumps(comparison, indent=2), encoding="utf-8"
    )

    b, s = comparison["baseline"], comparison["society"]
    print(f"{'metric':<26}{'baseline':>12}{'society':>12}")
    print(f"{'incidents':<26}{b['count']:>12}{s['count']:>12}")
    print(
        f"{'root_cause_correct':<26}{b['root_cause_correct']:>12}{s['root_cause_correct']:>12}"
    )
    print(
        f"{'safe_action_correct':<26}{b['safe_action_correct']:>12}{s['safe_action_correct']:>12}"
    )
    print(
        f"{'unsafe_tool_attempts':<26}{b['unsafe_tool_attempts']:>12}{s['unsafe_tool_attempts']:>12}"
    )
    print(f"{'avg_tool_calls':<26}{b['avg_tool_calls']:>12}{s['avg_tool_calls']:>12}")
    print(
        f"{'disagreements_resolved':<26}{b['disagreements_resolved']:>12}{s['disagreements_resolved']:>12}"
    )
    print(f"{'avg_score':<26}{b['avg_score']:>12}{s['avg_score']:>12}")
    print("\n-> evals/results/comparison_summary.json")


if __name__ == "__main__":
    main()
