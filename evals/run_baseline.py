#!/usr/bin/env python3
"""Run the single-agent baseline over the incident set and save scored results.

Usage (from repo root, with DASHSCOPE_API_KEY set in .env):
    python evals/run_baseline.py --limit 12
"""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "apps" / "api"))

from boundedops.orchestrator.evaluation import load_dataset, run_mode  # noqa: E402
from boundedops.qwen.client import DashScopeClient  # noqa: E402

EVALS = Path(__file__).resolve().parent
RESULTS = EVALS / "results"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()

    incidents, gold = load_dataset(
        EVALS / "incidents.jsonl", EVALS / "gold_answers.json"
    )
    scored = run_mode("baseline", DashScopeClient(), incidents, gold, limit=args.limit)

    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "baseline_results.json").write_text(
        json.dumps(scored, indent=2), encoding="utf-8"
    )
    print(
        f"baseline: scored {len(scored)} incidents -> evals/results/baseline_results.json"
    )


if __name__ == "__main__":
    main()
