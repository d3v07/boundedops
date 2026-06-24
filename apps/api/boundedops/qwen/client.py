from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol, runtime_checkable

from openai import OpenAI

from boundedops.config import get_logger
from boundedops.qwen.model_router import resolve_chain

logger = get_logger("qwen_client")


@dataclass(frozen=True)
class Completion:
    text: str
    tokens: int


@runtime_checkable
class QwenClient(Protocol):
    def complete(
        self,
        messages: list[dict],
        model: str,
        json_mode: bool = False,
        temperature: float = 0.2,
    ) -> Completion: ...


class DashScopeClient:
    def __init__(self) -> None:
        from boundedops.config import get_settings

        s = get_settings()
        self._client = OpenAI(
            api_key=s.dashscope_api_key or "placeholder",
            base_url=s.dashscope_base_url,
        )
        self._enable_thinking = s.enable_qwen_thinking

    def complete(
        self,
        messages: list[dict],
        model: str,
        json_mode: bool = False,
        temperature: float = 0.2,
    ) -> Completion:
        chain = resolve_chain(model)
        last_exc: Exception | None = None
        for candidate in chain:
            kwargs: dict = {
                "model": candidate,
                "messages": messages,
                "temperature": temperature,
                "extra_body": {"enable_thinking": self._enable_thinking},
            }
            if json_mode:
                kwargs["response_format"] = {"type": "json_object"}
            try:
                resp = self._client.chat.completions.create(**kwargs)
            except Exception as exc:  # quota / rate-limit / unavailable — roll over to the next model
                last_exc = exc
                logger.warning("qwen_model_unavailable", model=candidate, error=str(exc))
                continue
            if candidate != model:
                logger.warning("qwen_model_fallback", requested=model, used=candidate)
            content = resp.choices[0].message.content or ""
            tokens = resp.usage.total_tokens if getattr(resp, "usage", None) else 0
            return Completion(text=content, tokens=tokens)

        raise last_exc or RuntimeError(f"all fallback models exhausted for '{model}'")


class FakeQwenClient:
    def __init__(
        self,
        responses: list[str],
        tokens: int = 100,
        on_call: Callable[[list[dict], str], None] | None = None,
    ) -> None:
        self._responses: deque[str] = deque(responses)
        self._tokens = tokens
        self._on_call = on_call

    def complete(
        self,
        messages: list[dict],
        model: str,
        json_mode: bool = False,
        temperature: float = 0.2,
    ) -> Completion:
        if self._on_call is not None:
            self._on_call(messages, model)

        if not self._responses:
            raise RuntimeError("FakeQwenClient responses exhausted — add more scripted responses.")

        return Completion(text=self._responses.popleft(), tokens=self._tokens)
