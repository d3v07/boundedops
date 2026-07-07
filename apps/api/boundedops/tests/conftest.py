import pytest

from boundedops.config import get_settings


@pytest.fixture(autouse=True)
def _disable_env_negotiation_by_default(monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "enable_negotiation", False)
