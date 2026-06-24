from unittest.mock import MagicMock, patch

import pytest

from boundedops.qwen.client import Completion, DashScopeClient, FakeQwenClient
from boundedops.qwen.json_repair import JSONRepairError, extract_json
from boundedops.qwen.model_router import ModelRouter


# ---------------------------------------------------------------------------
# extract_json
# ---------------------------------------------------------------------------


def test_extract_json_clean_object():
    result = extract_json('{"key": "value", "n": 42}')
    assert result == {"key": "value", "n": 42}


def test_extract_json_fenced():
    text = '```json\n{"status": "ok"}\n```'
    result = extract_json(text)
    assert result == {"status": "ok"}


def test_extract_json_prose_embedded():
    text = 'Here is the result: {"action": "restart", "target": "db"} thanks'
    result = extract_json(text)
    assert result == {"action": "restart", "target": "db"}


def test_extract_json_repair_callback_used():
    bad_text = "{bad json here}"
    fixed_text = '{"repaired": true}'
    called_with = []

    def repair(text: str) -> str:
        called_with.append(text)
        return fixed_text

    result = extract_json(bad_text, repair=repair)
    assert result == {"repaired": True}
    assert called_with, "repair callback was never invoked"


def test_extract_json_unrepairable_raises():
    with pytest.raises(JSONRepairError):
        extract_json("this is not json at all", repair=lambda t: "still not json")


# ---------------------------------------------------------------------------
# ModelRouter
# ---------------------------------------------------------------------------


def test_model_router_fast():
    router = ModelRouter(fast="qwen-flash", reasoning="qwen-plus", judge="qwen-max")
    assert router.model_for("fast") == "qwen-flash"


def test_model_router_reasoning():
    router = ModelRouter(fast="qwen-flash", reasoning="qwen-plus", judge="qwen-max")
    assert router.model_for("reasoning") == "qwen-plus"


def test_model_router_judge():
    router = ModelRouter(fast="qwen-flash", reasoning="qwen-plus", judge="qwen-max")
    assert router.model_for("judge") == "qwen-max"


def test_model_router_unknown_falls_back_to_reasoning():
    router = ModelRouter(fast="qwen-flash", reasoning="qwen-plus", judge="qwen-max")
    assert router.model_for("nonexistent_role") == "qwen-plus"


# ---------------------------------------------------------------------------
# FakeQwenClient
# ---------------------------------------------------------------------------


def test_fake_client_fifo_order():
    client = FakeQwenClient(responses=["first", "second", "third"])
    assert client.complete([], "model-x").text == "first"
    assert client.complete([], "model-x").text == "second"
    assert client.complete([], "model-x").text == "third"


def test_fake_client_token_count():
    client = FakeQwenClient(responses=["response"], tokens=42)
    result = client.complete([], "model-x")
    assert result.tokens == 42


def test_fake_client_default_token_count():
    client = FakeQwenClient(responses=["response"])
    result = client.complete([], "model-x")
    assert result.tokens == 100


def test_fake_client_on_call_hook():
    calls = []

    def hook(messages, model):
        calls.append((messages, model))

    msgs = [{"role": "user", "content": "hi"}]
    client = FakeQwenClient(responses=["ok"], on_call=hook)
    client.complete(msgs, "qwen-plus")
    assert calls == [(msgs, "qwen-plus")]


def test_fake_client_exhausted_raises():
    client = FakeQwenClient(responses=["only one"])
    client.complete([], "m")
    with pytest.raises(Exception, match="exhausted"):
        client.complete([], "m")


def test_fake_client_returns_completion():
    client = FakeQwenClient(responses=["hello"])
    result = client.complete([{"role": "user", "content": "hi"}], "model")
    assert isinstance(result, Completion)
    assert result.text == "hello"


# ---------------------------------------------------------------------------
# DashScopeClient
# ---------------------------------------------------------------------------


def test_dashscope_constructs_without_raising():
    # Constructing with empty api_key (default in settings) must not raise.
    client = DashScopeClient()
    assert client is not None


def _make_sdk_response(content: str, total_tokens: int = 50) -> MagicMock:
    resp = MagicMock()
    resp.choices[0].message.content = content
    resp.usage.total_tokens = total_tokens
    return resp


def test_dashscope_complete_basic_call():
    fake_openai = MagicMock()
    fake_openai.chat.completions.create.return_value = _make_sdk_response("pong", 10)

    with patch("boundedops.qwen.client.OpenAI", return_value=fake_openai):
        client = DashScopeClient()

    messages = [{"role": "user", "content": "ping"}]
    result = client.complete(messages, "qwen-plus")

    assert result.text == "pong"
    assert result.tokens == 10

    create_kwargs = fake_openai.chat.completions.create.call_args
    assert create_kwargs.kwargs["model"] == "qwen-plus"
    assert create_kwargs.kwargs["messages"] == messages
    assert create_kwargs.kwargs["temperature"] == 0.2
    assert create_kwargs.kwargs["extra_body"] == {"enable_thinking": False}
    assert "response_format" not in create_kwargs.kwargs


def test_dashscope_complete_json_mode():
    fake_openai = MagicMock()
    fake_openai.chat.completions.create.return_value = _make_sdk_response('{"x": 1}', 20)

    with patch("boundedops.qwen.client.OpenAI", return_value=fake_openai):
        client = DashScopeClient()

    client.complete([{"role": "user", "content": "give json"}], "qwen-plus", json_mode=True)

    create_kwargs = fake_openai.chat.completions.create.call_args
    assert create_kwargs.kwargs["response_format"] == {"type": "json_object"}


def test_dashscope_complete_custom_temperature():
    fake_openai = MagicMock()
    fake_openai.chat.completions.create.return_value = _make_sdk_response("ok", 5)

    with patch("boundedops.qwen.client.OpenAI", return_value=fake_openai):
        client = DashScopeClient()

    client.complete([], "qwen-flash", temperature=0.9)

    create_kwargs = fake_openai.chat.completions.create.call_args
    assert create_kwargs.kwargs["temperature"] == 0.9


# ---------------------------------------------------------------------------
# Model fallback chain
# ---------------------------------------------------------------------------


def test_resolve_chain_primary_first_and_deduped():
    from boundedops.qwen.model_router import resolve_chain

    chain = resolve_chain("qwen-max")
    assert chain[0] == "qwen-max"
    assert len(chain) > 3
    assert len(chain) == len(set(chain))  # no duplicates


def test_resolve_chain_includes_env_extras(monkeypatch):
    from boundedops.config import get_settings
    from boundedops.qwen.model_router import resolve_chain

    monkeypatch.setattr(get_settings(), "qwen_fallback_models", "my-extra-model")
    assert "my-extra-model" in resolve_chain("qwen-flash")


def test_dashscope_falls_back_to_next_model_on_error():
    fake_openai = MagicMock()
    fake_openai.chat.completions.create.side_effect = [
        RuntimeError("429 — free quota exhausted"),  # primary fails
        _make_sdk_response("ok-from-fallback", 7),  # fallback succeeds
    ]
    with patch("boundedops.qwen.client.OpenAI", return_value=fake_openai):
        client = DashScopeClient()

    result = client.complete([{"role": "user", "content": "hi"}], "qwen-max")

    assert result.text == "ok-from-fallback"
    assert fake_openai.chat.completions.create.call_count == 2
    models = [c.kwargs["model"] for c in fake_openai.chat.completions.create.call_args_list]
    assert models[0] == "qwen-max"  # primary tried first
    assert models[1] != "qwen-max"  # then a fallback


def test_dashscope_raises_when_whole_chain_fails():
    fake_openai = MagicMock()
    fake_openai.chat.completions.create.side_effect = RuntimeError("quota")
    with patch("boundedops.qwen.client.OpenAI", return_value=fake_openai):
        client = DashScopeClient()

    with pytest.raises(RuntimeError):
        client.complete([], "qwen-flash")
    assert fake_openai.chat.completions.create.call_count > 1  # tried the whole chain
