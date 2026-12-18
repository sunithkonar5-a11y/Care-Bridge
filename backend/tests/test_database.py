from pathlib import Path
import sys

import pytest

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import app.database as database_mod


@pytest.mark.parametrize(
    ("raw_url", "expected_url"),
    [
        (
            "postgres://user:pass@ep-cool-host.us-east-2.aws.neon.tech/neondb?sslmode=require",
            "postgresql+psycopg://user:pass@ep-cool-host.us-east-2.aws.neon.tech/neondb?sslmode=require",
        ),
        (
            "postgresql://user:pass@ep-cool-host.us-east-2.aws.neon.tech/neondb?sslmode=require",
            "postgresql+psycopg://user:pass@ep-cool-host.us-east-2.aws.neon.tech/neondb?sslmode=require",
        ),
        (
            "postgresql+psycopg://user:pass@ep-cool-host.us-east-2.aws.neon.tech/neondb?sslmode=require",
            "postgresql+psycopg://user:pass@ep-cool-host.us-east-2.aws.neon.tech/neondb?sslmode=require",
        ),
        (
            "sqlite:///./carebridge.db",
            "sqlite:///./carebridge.db",
        ),
    ],
)
def test_normalize_database_url_and_engine_kwargs_without_connecting(
    monkeypatch, raw_url: str, expected_url: str
):
    captured = {}

    def fake_create_engine(url, **kwargs):
        captured["url"] = url
        captured["kwargs"] = kwargs
        return object()

    monkeypatch.setattr(database_mod, "create_engine", fake_create_engine)

    assert database_mod.normalize_database_url(raw_url) == expected_url

    engine = database_mod.create_db_engine(raw_url)
    assert engine is not None
    assert captured["url"] == expected_url
    assert captured["kwargs"]["future"] is True

    if expected_url.startswith("sqlite"):
        assert captured["kwargs"]["connect_args"] == {"check_same_thread": False}
        assert "pool_pre_ping" not in captured["kwargs"]
    else:
        assert captured["kwargs"]["connect_args"] == {}
        assert captured["kwargs"]["pool_pre_ping"] is True
