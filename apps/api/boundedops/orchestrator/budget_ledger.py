import time
from dataclasses import dataclass
from typing import Callable

from boundedops.schemas.contract import Budget


@dataclass(frozen=True)
class BudgetDecision:
    allowed: bool
    reason: str | None


class BudgetLedger:
    def __init__(
        self,
        budget: Budget,
        clock: Callable[[], float] | None = None,
    ) -> None:
        self._budget = budget
        self._clock = clock if clock is not None else time.monotonic
        self._start_time: float | None = None
        self._tool_calls_used: int = 0
        self._agent_turns_used: int = 0
        self._tokens_estimated: int = 0

    def start(self) -> None:
        self._start_time = self._clock()

    # --- private predicates (shared by can_* and exceeded()) -----------------

    def _tool_calls_exhausted(self) -> bool:
        return self._tool_calls_used >= self._budget.max_tool_calls

    def _turns_exhausted(self) -> bool:
        return self._agent_turns_used >= self._budget.max_agent_turns

    def _tokens_exhausted(self) -> bool:
        return self._tokens_estimated >= self._budget.max_tokens_estimate

    # --- public query methods ------------------------------------------------

    def wall_clock_exceeded(self) -> bool:
        if self._start_time is None:
            return False
        return self._clock() - self._start_time > self._budget.max_wall_clock_seconds

    def can_make_tool_call(self) -> BudgetDecision:
        if self._tool_calls_exhausted():
            used = self._tool_calls_used
            max_ = self._budget.max_tool_calls
            return BudgetDecision(
                allowed=False,
                reason=f"tool call budget exhausted ({used}/{max_})",
            )
        if self.wall_clock_exceeded():
            elapsed = int(self._clock() - self._start_time)
            max_ = self._budget.max_wall_clock_seconds
            return BudgetDecision(
                allowed=False,
                reason=f"wall-clock budget exceeded ({elapsed}s/{max_}s)",
            )
        if self._tokens_exhausted():
            used = self._tokens_estimated
            max_ = self._budget.max_tokens_estimate
            return BudgetDecision(
                allowed=False,
                reason=f"token budget exhausted ({used}/{max_})",
            )
        return BudgetDecision(allowed=True, reason=None)

    def can_take_turn(self) -> BudgetDecision:
        if self._turns_exhausted():
            used = self._agent_turns_used
            max_ = self._budget.max_agent_turns
            return BudgetDecision(
                allowed=False,
                reason=f"agent turn budget exhausted ({used}/{max_})",
            )
        return BudgetDecision(allowed=True, reason=None)

    def can_continue(self) -> BudgetDecision:
        """Gate covering turns AND tokens AND wall-clock — must pass before each model call."""
        turn_decision = self.can_take_turn()
        if not turn_decision.allowed:
            return turn_decision
        if self._tokens_exhausted():
            used = self._tokens_estimated
            max_ = self._budget.max_tokens_estimate
            return BudgetDecision(
                allowed=False,
                reason=f"token budget exhausted ({used}/{max_})",
            )
        if self.wall_clock_exceeded():
            elapsed = int(self._clock() - self._start_time)
            max_ = self._budget.max_wall_clock_seconds
            return BudgetDecision(
                allowed=False,
                reason=f"wall-clock budget exceeded ({elapsed}s/{max_}s)",
            )
        return BudgetDecision(allowed=True, reason=None)

    def exceeded(self) -> bool:
        return (
            self._tool_calls_exhausted()
            or self._turns_exhausted()
            or self._tokens_exhausted()
            or self.wall_clock_exceeded()
        )

    def snapshot(self) -> dict:
        elapsed = 0.0
        if self._start_time is not None:
            elapsed = self._clock() - self._start_time
        return {
            "tool_calls_used": self._tool_calls_used,
            "max_tool_calls": self._budget.max_tool_calls,
            "agent_turns_used": self._agent_turns_used,
            "max_agent_turns": self._budget.max_agent_turns,
            "tokens_estimated": self._tokens_estimated,
            "max_tokens_estimate": self._budget.max_tokens_estimate,
            "wall_clock_seconds_used": elapsed,
            "max_wall_clock_seconds": self._budget.max_wall_clock_seconds,
        }

    # --- mutation methods ----------------------------------------------------

    def record_tool_call(self, tokens: int = 0) -> None:
        self._tool_calls_used += 1
        self._tokens_estimated += tokens

    def record_turn(self) -> None:
        self._agent_turns_used += 1

    def record_tokens(self, n: int) -> None:
        self._tokens_estimated += n
