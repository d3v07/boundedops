from dataclasses import dataclass
from functools import lru_cache

# Every model on the DashScope Singapore (international) endpoint carries its own free token quota
# (~1M tokens/model), so when a model is rate-limited or quota-exhausted the client transparently
# rolls over to the next one in the chain — multiplying the total free runway. An unknown/invalid
# model id just raises and is skipped, so these lists are safe to over-populate.
_FAST_FALLBACKS = [
    "qwen-turbo",
    "qwen-turbo-latest",
    "qwen3-8b",
    "qwen3-14b",
    "qwen2.5-7b-instruct",
    "qwen2.5-14b-instruct",
]
_REASONING_FALLBACKS = [
    "qwen-plus-latest",
    "qwen-turbo",
    "qwen3-30b-a3b",
    "qwen3-32b",
    "qwen2.5-32b-instruct",
    "qwen2.5-14b-instruct",
    "qwq-32b",
]
_JUDGE_FALLBACKS = [
    "qwen-max-latest",
    "qwen-plus",
    "qwen-plus-latest",
    "qwen3-235b-a22b",
    "qwen2.5-72b-instruct",
    "qwen3-32b",
    "qwen2.5-32b-instruct",
]
# Used when the primary isn't one of the known tier leads. Kept to models confirmed accessible on
# this account's endpoint (the qwen2.5-* ids 403 here) and off the scarce qwen-plus quota.
_GENERIC_FALLBACKS = [
    "qwen-flash",
    "qwen-turbo",
    "qwen3-32b",
    "qwen3-30b-a3b",
]

# Primary model -> its tier's ordered fallback tail.
MODEL_FALLBACKS: dict[str, list[str]] = {
    "qwen-flash": _FAST_FALLBACKS,
    "qwen-plus": _REASONING_FALLBACKS,
    "qwen-max": _JUDGE_FALLBACKS,
}


def _extra_fallbacks() -> list[str]:
    from boundedops.config import get_settings

    raw = get_settings().qwen_fallback_models
    return [m.strip() for m in raw.split(",") if m.strip()]


def resolve_chain(model: str) -> list[str]:
    """Ordered models to try for a primary: the primary first, then its tier's fallbacks, then any
    operator-configured extras (QWEN_FALLBACK_MODELS). Deduped, order preserved."""
    tail = MODEL_FALLBACKS.get(model, _GENERIC_FALLBACKS)
    seen: set[str] = set()
    chain: list[str] = []
    for m in (model, *tail, *_extra_fallbacks()):
        if m and m not in seen:
            seen.add(m)
            chain.append(m)
    return chain


@dataclass(frozen=True)
class ModelRouter:
    fast: str
    reasoning: str
    judge: str

    def model_for(self, role: str) -> str:
        mapping = {
            "fast": self.fast,
            "reasoning": self.reasoning,
            "judge": self.judge,
        }
        return mapping.get(role, self.reasoning)


@lru_cache(maxsize=1)
def default_router() -> ModelRouter:
    from boundedops.config import get_settings

    s = get_settings()
    return ModelRouter(
        fast=s.qwen_model_fast, reasoning=s.qwen_model_reasoning, judge=s.qwen_model_judge
    )
