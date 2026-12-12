import asyncio
import gc
import shutil
from pathlib import Path

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from fastmcp import Client
from fastmcp.client.transports import StreamableHttpTransport
from pydantic import SecretStr

from app import main as app_main
from app.auth import dependencies as auth_dependencies
from app.auth.dependencies import extract_bearer_token, verify_supabase_token
from app.config import Settings
from app.providers.exercisedb import ExerciseDBProvider
from app.providers.factory import get_exercise_provider
from app.providers.seed import SeedExerciseProvider
from app.repositories import supabase_training as training_repository_module
from app.repositories.supabase_training import TrainingRepository
from app.routers import account, admin, exercise_images, oauth_metadata
from app.services import supabase as supabase_module
from app.services.exercise_sync import safe_error_message
from app.services.supabase import SupabaseService
from app.services.training_analytics import (
    TrainingAnalyticsService,
    estimated_one_rep_max,
    validate_days,
)
from app.services.workout_import import WorkoutImportService


def make_settings(**overrides: object) -> Settings:
    values = {
        "supabase_url": "https://example.supabase.co",
        "supabase_anon_key": SecretStr("anon-key"),
        "supabase_service_role_key": SecretStr("service-role"),
        "admin_api_key": SecretStr(""),
        "exercise_api_key": SecretStr(""),
    }
    values.update(overrides)
    return Settings(**values)


@pytest.mark.asyncio
async def test_admin_key_uses_constant_time_compare(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[tuple[str, str]] = []

    def fake_compare_digest(provided: str, expected: str) -> bool:
        calls.append((provided, expected))
        return provided == expected

    monkeypatch.setattr(
        admin, "get_settings", lambda: make_settings(admin_api_key=SecretStr("secret"))
    )
    monkeypatch.setattr(admin.secrets, "compare_digest", fake_compare_digest)

    await admin.require_admin_key("secret")

    assert calls == [("secret", "secret")]


@pytest.mark.asyncio
async def test_admin_key_rejects_missing_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        admin, "get_settings", lambda: make_settings(admin_api_key=SecretStr("secret"))
    )

    with pytest.raises(HTTPException) as exc_info:
        await admin.require_admin_key(None)

    assert exc_info.value.status_code == 401


def test_exercise_provider_requires_explicit_seed_provider() -> None:
    settings = make_settings(exercise_api_provider="seed")

    assert isinstance(get_exercise_provider(settings), SeedExerciseProvider)


def test_exercisedb_provider_requires_credentials() -> None:
    settings = make_settings(exercise_api_provider="exercisedb")

    with pytest.raises(ValueError, match="ExerciseDB provider requires"):
        get_exercise_provider(settings)


def test_exercisedb_provider_uses_credentials_when_available() -> None:
    settings = make_settings(
        exercise_api_provider="exercisedb",
        exercise_api_key=SecretStr("rapidapi-key"),
        exercise_api_host="exercisedb.p.rapidapi.com",
    )

    assert isinstance(get_exercise_provider(settings), ExerciseDBProvider)


def test_exercisedb_provider_normalizes_current_api_fields() -> None:
    settings = make_settings(
        exercise_api_provider="exercisedb",
        exercise_api_key=SecretStr("rapidapi-key"),
        exercise_api_host="exercisedb.p.rapidapi.com",
    )
    provider = ExerciseDBProvider(settings)

    exercise = provider._normalize(
        {
            "id": "0001",
            "name": "3/4 sit-up",
            "target": "abs",
            "bodyPart": "waist",
            "equipment": "body weight",
            "secondaryMuscles": ["hip flexors"],
        }
    )

    assert exercise.external_id == "0001"
    assert exercise.primary_muscle == "Abs"
    assert exercise.body_part == "Waist"
    assert exercise.equipment == "Body Weight"
    assert exercise.secondary_muscles == ["Hip Flexors"]
    assert exercise.image_url == "/api/exercise-images/0001?resolution=180"
    assert exercise.thumbnail_url == "/api/exercise-images/0001?resolution=180"


def test_exercisedb_provider_uses_proxy_image_url_over_provider_url() -> None:
    settings = make_settings(
        exercise_api_provider="exercisedb",
        exercise_api_key=SecretStr("rapidapi-key"),
        exercise_api_host="exercisedb.p.rapidapi.com",
    )
    provider = ExerciseDBProvider(settings)

    exercise = provider._normalize(
        {
            "exerciseId": "0002",
            "name": "push up",
            "imageUrl": "https://provider.example/raw.gif",
            "targetMuscles": ["chest"],
        }
    )

    assert exercise.image_url == "/api/exercise-images/0002?resolution=180"


@pytest.mark.asyncio
async def test_exercisedb_provider_falls_back_to_body_part_endpoints(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = make_settings(
        exercise_api_provider="exercisedb",
        exercise_api_key=SecretStr("rapidapi-key"),
        exercise_api_host="exercisedb.p.rapidapi.com",
        exercise_sync_page_size=2,
    )
    FakeAsyncClient.requests = []
    FakeAsyncClient.statuses = [403, 200, 200, 200]
    FakeAsyncClient.pages = [
        [{"message": "not subscribed"}],
        ["back"],
        [
            {
                "exerciseId": "0001",
                "name": "pull up",
                "targetMuscles": ["lats"],
                "bodyParts": ["back"],
                "equipments": ["body weight"],
            },
            {
                "exerciseId": "0002",
                "name": "chin up",
                "targetMuscles": ["lats"],
                "bodyParts": ["back"],
                "equipments": ["body weight"],
            },
        ],
        [],
    ]
    monkeypatch.setattr("app.providers.exercisedb.httpx.AsyncClient", FakeAsyncClient)

    provider = ExerciseDBProvider(settings)
    exercises = await provider.list_exercises()

    assert [exercise.name for exercise in exercises] == ["pull up", "chin up"]
    assert FakeAsyncClient.requests[0]["url"] == "https://exercisedb.p.rapidapi.com/exercises"
    assert (
        FakeAsyncClient.requests[1]["url"]
        == "https://exercisedb.p.rapidapi.com/exercises/bodyPartList"
    )
    assert (
        FakeAsyncClient.requests[2]["url"]
        == "https://exercisedb.p.rapidapi.com/exercises/bodyPart/back"
    )


@pytest.mark.asyncio
async def test_exercise_image_proxy_streams_provider_gif(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = make_settings(
        exercise_api_provider="exercisedb",
        exercise_api_key=SecretStr("rapidapi-key"),
        exercise_api_host="exercisedb.p.rapidapi.com",
    )
    cache_dir = Path("pytest-cache-files-exercise-images-stream")
    shutil.rmtree(cache_dir, ignore_errors=True)
    monkeypatch.setattr(exercise_images, "get_settings", lambda: settings)
    monkeypatch.setattr(exercise_images, "IMAGE_CACHE_DIR", cache_dir)
    monkeypatch.setattr(exercise_images, "SupabaseService", FakeImageCacheService)
    monkeypatch.setattr(exercise_images, "read_persistent_cache", async_none)
    monkeypatch.setattr(exercise_images, "ensure_visible_exercise", async_none)
    monkeypatch.setattr(exercise_images, "fetch_provider_image", async_provider_image)

    try:
        response = await exercise_images.get_exercise_image(
            "0001", "180", auth_dependencies.AuthenticatedUser(id="user-1")
        )
    finally:
        shutil.rmtree(cache_dir, ignore_errors=True)

    assert response.media_type == "image/gif"
    assert response.body == b"GIF89a"


@pytest.mark.asyncio
async def test_exercise_image_proxy_serves_cached_image_without_provider(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = make_settings()
    cache_dir = Path("pytest-cache-files-exercise-images-cached")
    shutil.rmtree(cache_dir, ignore_errors=True)
    monkeypatch.setattr(exercise_images, "get_settings", lambda: settings)
    monkeypatch.setattr(exercise_images, "IMAGE_CACHE_DIR", cache_dir)
    exercise_images.write_cached_image("0001", "180", b"GIF89a", "image/gif")

    try:
        response = await exercise_images.get_exercise_image("0001", "180")
    finally:
        shutil.rmtree(cache_dir, ignore_errors=True)

    assert response.media_type == "image/gif"
    assert response.body == b"GIF89a"


@pytest.mark.asyncio
async def test_exercise_image_proxy_caps_daily_provider_cache_misses(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = make_settings(
        exercise_api_provider="exercisedb",
        exercise_api_key=SecretStr("rapidapi-key"),
        exercise_api_host="exercisedb.p.rapidapi.com",
    )
    cache_dir = Path("pytest-cache-files-exercise-images-daily-limit")
    shutil.rmtree(cache_dir, ignore_errors=True)
    monkeypatch.setattr(exercise_images, "get_settings", lambda: settings)
    monkeypatch.setattr(exercise_images, "IMAGE_CACHE_DIR", cache_dir)
    monkeypatch.setattr(exercise_images, "SupabaseService", FakeQuotaImageCacheService)
    monkeypatch.setattr(exercise_images, "read_persistent_cache", async_none)
    monkeypatch.setattr(exercise_images, "ensure_visible_exercise", async_none)

    try:
        with pytest.raises(HTTPException) as exc_info:
            await exercise_images.get_exercise_image(
                "0001", "180", auth_dependencies.AuthenticatedUser(id="user-1")
            )
    finally:
        shutil.rmtree(cache_dir, ignore_errors=True)

    assert exc_info.value.status_code == 429


@pytest.mark.asyncio
async def test_exercise_image_proxy_surfaces_provider_rate_limit(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = make_settings(
        exercise_api_provider="exercisedb",
        exercise_api_key=SecretStr("rapidapi-key"),
        exercise_api_host="exercisedb.p.rapidapi.com",
    )

    monkeypatch.setattr(exercise_images, "get_settings", lambda: settings)
    monkeypatch.setattr(exercise_images, "SupabaseService", FakeImageCacheService)
    monkeypatch.setattr(exercise_images, "read_persistent_cache", async_none)
    monkeypatch.setattr(exercise_images, "ensure_visible_exercise", async_none)
    monkeypatch.setattr(exercise_images, "fetch_provider_image", async_rate_limited_image)

    with pytest.raises(HTTPException) as exc_info:
        await exercise_images.get_exercise_image(
            "0001", "180", auth_dependencies.AuthenticatedUser(id="user-1")
        )

    assert exc_info.value.status_code == 429


class FakeImageCacheService:
    def __init__(self, _settings: Settings) -> None:
        return None

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args: object) -> None:
        return None

    async def rpc(self, *_args: object, **_kwargs: object) -> str:
        return "claimed"

    async def upload_storage_object(self, *_args: object, **_kwargs: object) -> None:
        return None

    async def upsert(self, *_args: object, **_kwargs: object) -> list[object]:
        return []

    async def select_all(self, *_args: object, **_kwargs: object) -> list[object]:
        return []

    async def delete_storage_objects(self, *_args: object, **_kwargs: object) -> None:
        return None

    async def delete(self, *_args: object, **_kwargs: object) -> None:
        return None

    @staticmethod
    def in_filter(values) -> str:
        return f"in.({','.join(values)})"


class FakeQuotaImageCacheService(FakeImageCacheService):
    async def rpc(self, *_args: object, **_kwargs: object) -> str:
        return "quota"


async def async_none(*_args: object, **_kwargs: object):
    return None


async def async_provider_image(*_args: object, **_kwargs: object):
    return exercise_images.ProviderImage(b"GIF89a", "image/gif", 200)


async def async_rate_limited_image(*_args: object, **_kwargs: object):
    return exercise_images.ProviderImage(b"rate limited", "text/plain", 429)


@pytest.mark.asyncio
async def test_exercise_image_proxy_rejects_invalid_ids() -> None:
    with pytest.raises(HTTPException) as exc_info:
        await exercise_images.get_exercise_image("../0001", "180")

    assert exc_info.value.status_code == 400


@pytest.mark.asyncio
async def test_exercise_image_proxy_coalesces_ten_concurrent_opens(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = make_settings(
        exercise_api_provider="exercisedb",
        exercise_api_key=SecretStr("rapidapi-key"),
        exercise_api_host="exercisedb.p.rapidapi.com",
    )
    cache_dir = Path("pytest-cache-files-exercise-images-concurrent")
    shutil.rmtree(cache_dir, ignore_errors=True)
    calls = 0

    async def fetch_once(*_args: object, **_kwargs: object):
        nonlocal calls
        calls += 1
        await asyncio.sleep(0.01)
        return exercise_images.ProviderImage(b"GIF89a", "image/gif", 200)

    monkeypatch.setattr(exercise_images, "get_settings", lambda: settings)
    monkeypatch.setattr(exercise_images, "IMAGE_CACHE_DIR", cache_dir)
    monkeypatch.setattr(exercise_images, "SupabaseService", FakeImageCacheService)
    monkeypatch.setattr(exercise_images, "read_persistent_cache", async_none)
    monkeypatch.setattr(exercise_images, "ensure_visible_exercise", async_none)
    monkeypatch.setattr(exercise_images, "fetch_provider_image", fetch_once)
    user = auth_dependencies.AuthenticatedUser(id="user-1")
    try:
        responses = await asyncio.gather(
            *[exercise_images.get_exercise_image("concurrent", "180", user) for _ in range(10)]
        )
    finally:
        shutil.rmtree(cache_dir, ignore_errors=True)

    assert calls == 1
    assert all(response.body == b"GIF89a" for response in responses)


def test_exercise_image_fetch_locks_do_not_accumulate() -> None:
    exercise_images._fetch_locks.clear()

    for index in range(100):
        exercise_images.fetch_lock(f"missing-{index}", "180")
    gc.collect()

    assert len(exercise_images._fetch_locks) == 0


class FakeResponse:
    def __init__(
        self,
        payload: object,
        status_code: int = 200,
        headers: dict[str, str] | None = None,
    ) -> None:
        self.payload = payload
        self.status_code = status_code
        self.headers = headers or {}

    def raise_for_status(self) -> None:
        return None

    @property
    def content(self) -> bytes:
        return self.payload if isinstance(self.payload, bytes) else b""

    def json(self) -> object:
        return self.payload


class FakeAsyncClient:
    requests: list[dict[str, object]] = []
    pages: list[list[dict[str, object]]] = []
    statuses: list[int] = []
    auth_payload: dict[str, object] = {"id": "user-1", "email": "user@example.com"}
    auth_status_code = 200
    closed = False

    def __init__(self, **kwargs: object) -> None:
        self.kwargs = kwargs

    async def __aenter__(self) -> "FakeAsyncClient":
        return self

    async def __aexit__(self, *_exc_info: object) -> None:
        type(self).closed = True

    async def get(
        self,
        url: str,
        *,
        headers: dict[str, str] | None = None,
        params: dict[str, str] | None = None,
    ) -> FakeResponse:
        self.requests.append({"url": url, "headers": headers or {}, "params": params or {}})
        if url.endswith("/auth/v1/user"):
            return FakeResponse(self.auth_payload, self.auth_status_code)
        status = self.statuses.pop(0) if self.statuses else 200
        return FakeResponse(self.pages.pop(0), status)

    async def post(self, *args: object, **kwargs: object) -> FakeResponse:
        return FakeResponse([{"id": "row-1"}])

    async def patch(self, *args: object, **kwargs: object) -> FakeResponse:
        return FakeResponse([])

    async def delete(self, url: str, **kwargs: object) -> FakeResponse:
        self.requests.append({"url": url, **kwargs})
        return FakeResponse({})

    async def aclose(self) -> None:
        type(self).closed = True


@pytest.mark.asyncio
async def test_supabase_select_all_uses_range_headers_order_limit_and_in_filters(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    FakeAsyncClient.requests = []
    FakeAsyncClient.pages = [
        [{"id": "a"}, {"id": "b"}],
        [{"id": "c"}],
    ]
    FakeAsyncClient.closed = False
    monkeypatch.setattr(supabase_module.httpx, "AsyncClient", FakeAsyncClient)

    async with SupabaseService(make_settings()) as service:
        rows = await service.select_all(
            "exercise_aliases",
            "id,exercise_id",
            page_size=2,
            in_filters={"exercise_id": ["ex-1", "ex-2"]},
            order="created_at.desc",
        )

    assert rows == [{"id": "a"}, {"id": "b"}, {"id": "c"}]
    assert FakeAsyncClient.requests[0]["headers"] == {"Range-Unit": "items", "Range": "0-1"}
    assert FakeAsyncClient.requests[1]["headers"] == {"Range-Unit": "items", "Range": "2-3"}
    assert FakeAsyncClient.requests[0]["params"]["exercise_id"] == "in.(ex-1,ex-2)"
    assert FakeAsyncClient.requests[0]["params"]["order"] == "created_at.desc"
    assert FakeAsyncClient.closed


@pytest.mark.asyncio
async def test_supabase_empty_in_filter_short_circuits(monkeypatch: pytest.MonkeyPatch) -> None:
    FakeAsyncClient.requests = []
    FakeAsyncClient.pages = []
    monkeypatch.setattr(supabase_module.httpx, "AsyncClient", FakeAsyncClient)
    service = SupabaseService(make_settings())

    try:
        rows = await service.select("exercise_aliases", in_filters={"exercise_id": []})
    finally:
        await service.aclose()

    assert rows == []
    assert FakeAsyncClient.requests == []


@pytest.mark.asyncio
async def test_supabase_select_validates_ranges_and_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(supabase_module.httpx, "AsyncClient", FakeAsyncClient)
    service = SupabaseService(make_settings())

    try:
        with pytest.raises(ValueError, match="range_start and range_end"):
            await service.select("exercise_aliases", range_start=0)
        with pytest.raises(ValueError, match="limit"):
            await service.select("exercise_aliases", limit=0)
    finally:
        await service.aclose()


@pytest.mark.asyncio
async def test_supabase_select_all_validates_page_size(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(supabase_module.httpx, "AsyncClient", FakeAsyncClient)
    service = SupabaseService(make_settings())

    try:
        with pytest.raises(ValueError, match="page_size"):
            await service.select_all("exercise_aliases", page_size=0)
    finally:
        await service.aclose()


def test_supabase_in_filter_quotes_special_values() -> None:
    assert (
        SupabaseService.in_filter(["plain", "needs,quotes", "has(paren)"])
        == 'in.(plain,"needs,quotes","has(paren)")'
    )


@pytest.mark.asyncio
async def test_supabase_delete_auth_user_calls_admin_endpoint(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    FakeAsyncClient.requests = []
    monkeypatch.setattr(supabase_module.httpx, "AsyncClient", FakeAsyncClient)
    service = SupabaseService(make_settings())

    try:
        await service.delete_auth_user("user-1")
    finally:
        await service.aclose()

    assert (
        FakeAsyncClient.requests[0]["url"]
        == "https://example.supabase.co/auth/v1/admin/users/user-1"
    )


def test_delete_account_uses_authenticated_user_id(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[str] = []
    monkeypatch.setattr(account, "get_settings", lambda: make_settings())

    class FakeAccountSupabaseService:
        def __init__(self, _settings: Settings) -> None:
            return None

        async def __aenter__(self) -> "FakeAccountSupabaseService":
            return self

        async def __aexit__(self, *_exc_info: object) -> None:
            return None

        async def delete_auth_user(self, user_id: str) -> None:
            calls.append(user_id)

        async def select_all(self, *_args: object, **_kwargs: object) -> list[object]:
            return []

        async def delete_storage_objects(self, *_args: object, **_kwargs: object) -> None:
            return None

        async def list_storage_objects(self, *_args: object, **_kwargs: object) -> list[str]:
            return []

    monkeypatch.setattr(account, "SupabaseService", FakeAccountSupabaseService)
    app = app_main.create_app()
    app.dependency_overrides[account.get_authenticated_user] = lambda: (
        auth_dependencies.AuthenticatedUser(id="user-1")
    )

    with TestClient(app) as client:
        response = client.delete("/account")

    assert response.status_code == 200
    assert response.json() == {"deleted": True}
    assert calls == ["user-1"]


def test_extract_bearer_token_rejects_missing_or_empty_tokens() -> None:
    with pytest.raises(HTTPException) as missing:
        extract_bearer_token(None)
    with pytest.raises(HTTPException) as empty:
        extract_bearer_token("Bearer ")

    assert missing.value.status_code == 401
    assert empty.value.status_code == 401


def test_extract_bearer_token_returns_token() -> None:
    assert extract_bearer_token("Bearer token-1") == "token-1"
    assert extract_bearer_token("bearer token-2") == "token-2"


def test_settings_preserves_legacy_frontend_origin() -> None:
    settings = make_settings(
        frontend_url="https://new.example", frontend_origin="https://old.example"
    )

    assert settings.allowed_frontend_origins == [
        "capacitor://localhost",
        "http://localhost:5173",
        "https://new.example",
        "https://old.example",
    ]


def test_capacitor_origin_can_call_authenticated_backend_routes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(app_main, "get_settings", lambda: make_settings())

    with TestClient(app_main.create_app()) as client:
        response = client.options(
            "/account",
            headers={
                "Origin": "capacitor://localhost",
                "Access-Control-Request-Method": "DELETE",
                "Access-Control-Request-Headers": "authorization",
            },
        )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "capacitor://localhost"


@pytest.mark.asyncio
async def test_oauth_protected_resource_metadata_uses_public_backend_url(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = make_settings(
        backend_public_url="https://api.example.com/",
        frontend_url="https://app.example.com",
    )
    monkeypatch.setattr(oauth_metadata, "get_settings", lambda: settings)

    metadata = await oauth_metadata.oauth_protected_resource(object())

    assert metadata == {
        "resource": "https://api.example.com/mcp",
        "authorization_servers": ["https://example.supabase.co/auth/v1"],
        "scopes_supported": ["openid", "email", "profile"],
        "resource_documentation": "https://app.example.com",
    }


def test_oauth_metadata_endpoint_is_public(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        app_main,
        "get_settings",
        lambda: make_settings(
            backend_public_url="https://api.example.com",
            frontend_url="https://app.example.com",
        ),
    )
    monkeypatch.setattr(
        oauth_metadata,
        "get_settings",
        lambda: make_settings(
            backend_public_url="https://api.example.com",
            frontend_url="https://app.example.com",
        ),
    )

    client = TestClient(app_main.create_app())

    response = client.get("/.well-known/oauth-protected-resource")

    assert response.status_code == 200
    assert response.json()["resource"] == "https://api.example.com/mcp"
    assert response.json()["authorization_servers"] == ["https://example.supabase.co/auth/v1"]


def test_unauthenticated_mcp_returns_bearer_resource_metadata_challenge(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        app_main,
        "get_settings",
        lambda: make_settings(backend_public_url="https://api.example.com"),
    )

    client = TestClient(app_main.create_app())

    response = client.post("/mcp")

    assert response.status_code == 401
    assert (
        response.headers["www-authenticate"]
        == 'Bearer resource_metadata="https://api.example.com/.well-known/oauth-protected-resource"'
    )


def test_authenticated_mcp_request_checks_supabase_user_token(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[str] = []
    settings = make_settings(backend_public_url="https://api.example.com")
    monkeypatch.setattr(app_main, "get_settings", lambda: settings)

    async def fake_verify_supabase_token(token: str, resolved_settings: Settings):
        calls.append(token)
        assert resolved_settings is settings
        return auth_dependencies.AuthenticatedUser(id="user-1")

    monkeypatch.setattr(app_main, "verify_supabase_token", fake_verify_supabase_token)
    with TestClient(app_main.create_app()) as client:
        response = client.post("/mcp", headers={"Authorization": "Bearer access-token"})

    assert calls
    assert set(calls) == {"access-token"}
    assert response.status_code != 401


@pytest.mark.asyncio
async def test_mcp_tool_reuses_outer_verified_user(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = make_settings()
    calls = 0

    async def outer_verify(_token: str, _settings: Settings):
        nonlocal calls
        calls += 1
        return auth_dependencies.AuthenticatedUser(id="user-1")

    async def inner_verify(*_args: object, **_kwargs: object):
        raise AssertionError("MCP tool must reuse middleware authentication")

    async def recent_workouts(_self, user_id: str, _days: int) -> dict[str, str]:
        return {"user_id": user_id}

    monkeypatch.setattr(app_main, "get_settings", lambda: settings)
    monkeypatch.setattr(app_main, "verify_supabase_token", outer_verify)
    monkeypatch.setattr("app.mcp.server.verify_supabase_token", inner_verify)
    monkeypatch.setattr(TrainingAnalyticsService, "get_recent_workouts", recent_workouts)
    app = app_main.create_app()

    def client_factory(**kwargs) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test", **kwargs
        )

    transport = StreamableHttpTransport(
        "http://test/mcp/",
        headers={"Authorization": "Bearer access-token"},
        httpx_client_factory=client_factory,
    )
    async with app.router.lifespan_context(app):
        async with Client(transport) as client:
            result = await client.call_tool("get_recent_workouts", {"days": 1})

    assert calls >= 1
    assert result.data == {"user_id": "user-1"}


@pytest.mark.asyncio
async def test_mcp_exposes_idempotent_workout_import_tool(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = make_settings()

    async def outer_verify(_token: str, _settings: Settings):
        return auth_dependencies.AuthenticatedUser(id="user-1", client_id="client-1")

    async def import_workouts(
        _self,
        user: auth_dependencies.AuthenticatedUser,
        source: str,
        workouts: list[object],
        *,
        dry_run: bool,
    ) -> dict[str, object]:
        return {
            "user_id": user.id,
            "client_id": user.client_id,
            "source": source,
            "received": len(workouts),
            "dry_run": dry_run,
        }

    monkeypatch.setattr(app_main, "get_settings", lambda: settings)
    monkeypatch.setattr(app_main, "verify_supabase_token", outer_verify)
    monkeypatch.setattr(WorkoutImportService, "import_workouts", import_workouts)
    app = app_main.create_app()

    def client_factory(**kwargs) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test", **kwargs
        )

    transport = StreamableHttpTransport(
        "http://test/mcp/",
        headers={"Authorization": "Bearer access-token"},
        httpx_client_factory=client_factory,
    )
    async with app.router.lifespan_context(app):
        async with Client(transport) as client:
            tools = await client.list_tools()
            result = await client.call_tool(
                "import_workouts",
                {"source": "hevy", "workouts": [{"id": "one"}], "dry_run": True},
            )

    import_tool = next(item for item in tools if item.name == "import_workouts")
    assert import_tool.annotations.readOnlyHint is False
    assert import_tool.annotations.idempotentHint is True
    assert result.data == {
        "user_id": "user-1",
        "client_id": "client-1",
        "source": "hevy",
        "received": 1,
        "dry_run": True,
    }


@pytest.mark.asyncio
async def test_verify_supabase_token_calls_auth_user_endpoint(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    FakeAsyncClient.requests = []
    FakeAsyncClient.auth_payload = {"id": "user-1", "email": "user@example.com"}
    FakeAsyncClient.auth_status_code = 200
    monkeypatch.setattr(auth_dependencies.httpx, "AsyncClient", FakeAsyncClient)

    user = await verify_supabase_token("access-token", make_settings())

    assert user.id == "user-1"
    assert FakeAsyncClient.requests[0]["url"] == "https://example.supabase.co/auth/v1/user"
    assert FakeAsyncClient.requests[0]["headers"]["apikey"] == "anon-key"
    assert FakeAsyncClient.requests[0]["headers"]["authorization"] == "Bearer access-token"


@pytest.mark.asyncio
async def test_verify_supabase_token_rejects_invalid_token(monkeypatch: pytest.MonkeyPatch) -> None:
    FakeAsyncClient.requests = []
    FakeAsyncClient.auth_payload = {"message": "invalid"}
    FakeAsyncClient.auth_status_code = 401
    monkeypatch.setattr(auth_dependencies.httpx, "AsyncClient", FakeAsyncClient)

    with pytest.raises(HTTPException) as exc_info:
        await verify_supabase_token("bad-token", make_settings())

    assert exc_info.value.status_code == 401


@pytest.mark.asyncio
async def test_verify_supabase_token_rejects_missing_user_id(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    FakeAsyncClient.requests = []
    FakeAsyncClient.auth_payload = {"email": "user@example.com"}
    FakeAsyncClient.auth_status_code = 200
    monkeypatch.setattr(auth_dependencies.httpx, "AsyncClient", FakeAsyncClient)

    with pytest.raises(HTTPException) as exc_info:
        await verify_supabase_token("bad-token", make_settings())

    assert exc_info.value.status_code == 401


class FakeSupabaseService:
    instances: list["FakeSupabaseService"] = []

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.calls: list[dict[str, object]] = []
        self.instances.append(self)

    async def __aenter__(self) -> "FakeSupabaseService":
        return self

    async def __aexit__(self, *_exc_info: object) -> None:
        return None

    async def select(
        self,
        table: str,
        select: str = "*",
        **kwargs: object,
    ) -> list[dict[str, object]]:
        self.calls.append({"method": "select", "table": table, "select": select, "kwargs": kwargs})
        return [{"id": "workout-1", "user_id": "user-1"}]

    async def select_all(
        self,
        table: str,
        select: str = "*",
        **kwargs: object,
    ) -> list[dict[str, object]]:
        self.calls.append(
            {"method": "select_all", "table": table, "select": select, "kwargs": kwargs}
        )
        return []


@pytest.mark.asyncio
async def test_training_repository_scopes_workout_reads_to_user(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    FakeSupabaseService.instances = []
    monkeypatch.setattr(training_repository_module, "SupabaseService", FakeSupabaseService)

    async with TrainingRepository(make_settings()) as repository:
        await repository.get_workout("user-1", "workout-1")

    call = FakeSupabaseService.instances[0].calls[0]
    assert call["table"] == "workouts"
    assert call["kwargs"]["user_id"] == "eq.user-1"
    assert call["kwargs"]["id"] == "eq.workout-1"


@pytest.mark.asyncio
async def test_training_repository_scopes_profile_reads_to_user(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    FakeSupabaseService.instances = []
    monkeypatch.setattr(training_repository_module, "SupabaseService", FakeSupabaseService)

    async with TrainingRepository(make_settings()) as repository:
        await repository.get_profile("user-1")

    call = FakeSupabaseService.instances[0].calls[0]
    assert call["table"] == "profiles"
    assert call["kwargs"]["id"] == "eq.user-1"


@pytest.mark.asyncio
async def test_training_repository_scopes_visible_exercises_to_global_or_user(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    FakeSupabaseService.instances = []
    monkeypatch.setattr(training_repository_module, "SupabaseService", FakeSupabaseService)

    async with TrainingRepository(make_settings()) as repository:
        await repository.get_visible_exercises("user-1", exercise_ids=["exercise-1"])

    call = FakeSupabaseService.instances[0].calls[0]
    assert call["table"] == "exercises"
    assert call["kwargs"]["is_active"] == "eq.true"
    assert call["kwargs"]["or"] == "(user_id.is.null,user_id.eq.user-1)"
    assert call["kwargs"]["in_filters"] == {"id": ["exercise-1"]}


def test_estimated_one_rep_max_excludes_high_rep_sets() -> None:
    assert estimated_one_rep_max(100, 5) == 116.67
    assert estimated_one_rep_max(100, 16) is None


def test_validate_days_rejects_out_of_range_values() -> None:
    with pytest.raises(ValueError, match="days"):
        validate_days(0)
    with pytest.raises(ValueError, match="days"):
        validate_days(3651)


def test_safe_error_message_is_bounded_and_has_fallback() -> None:
    assert safe_error_message(RuntimeError("")) == "RuntimeError"
    assert len(safe_error_message(RuntimeError("x" * 600))) == 500


class FakeTrainingRepository:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def __aenter__(self) -> "FakeTrainingRepository":
        return self

    async def __aexit__(self, *_exc_info: object) -> None:
        return None

    async def get_profile(self, user_id: str) -> dict[str, object]:
        assert user_id == "user-1"
        return {
            "id": "user-1",
            "first_name": "Ada",
            "last_name": "Lovelace",
            "display_name": "Ada Lovelace",
            "age": 32,
            "body_weight_lbs": 140,
            "height_inches": 66,
            "training_goal": "strength",
            "training_experience": "intermediate",
            "limitations": "knee sensitivity",
            "private_internal_field": "not returned",
        }

    async def find_exercise_by_name(self, user_id: str, exercise_name: str) -> dict[str, object]:
        assert user_id == "user-1"
        assert exercise_name == "Bench Press"
        return {
            "id": "exercise-1",
            "name": "Bench Press",
            "equipment": "barbell",
            "primary_muscle": "chest",
        }

    async def get_recent_workouts(self, user_id: str, days: int) -> list[dict[str, object]]:
        assert user_id == "user-1"
        assert days == 90
        return [
            {
                "id": "workout-1",
                "started_at": "2026-06-01T12:00:00+00:00",
                "completed_at": "2026-06-01T13:00:00+00:00",
            },
            {
                "id": "workout-2",
                "started_at": "2026-06-08T12:00:00+00:00",
                "completed_at": "2026-06-08T13:00:00+00:00",
            },
        ]

    async def get_workout_exercises_by_workouts(
        self, workout_ids: list[str]
    ) -> list[dict[str, object]]:
        assert workout_ids == ["workout-1", "workout-2"]
        return [
            {"id": "we-1", "workout_id": "workout-1", "exercise_id": "exercise-1"},
            {"id": "we-2", "workout_id": "workout-2", "exercise_id": "exercise-1"},
        ]

    async def get_sets_by_workout_exercises(self, ids: list[str]) -> list[dict[str, object]]:
        assert ids == ["we-1", "we-2"]
        return [
            {
                "id": "set-1",
                "workout_exercise_id": "we-1",
                "weight": 100,
                "reps": 5,
                "is_completed": True,
            },
            {
                "id": "set-2",
                "workout_exercise_id": "we-2",
                "weight": 110,
                "reps": 5,
                "is_completed": True,
            },
        ]


@pytest.mark.asyncio
async def test_strength_progress_returns_structured_summary(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        "app.services.training_analytics.TrainingRepository", FakeTrainingRepository
    )

    result = await TrainingAnalyticsService(make_settings()).get_strength_progress(
        "user-1",
        "Bench Press",
    )

    assert result["exercise"]["name"] == "Bench Press"
    assert result["performances"][0]["best_set"]["estimated_1rm"] == 116.67
    assert result["summary"]["classification"] == "progressing"


@pytest.mark.asyncio
async def test_user_profile_returns_recommendation_context(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "app.services.training_analytics.TrainingRepository", FakeTrainingRepository
    )

    result = await TrainingAnalyticsService(make_settings()).get_user_profile("user-1")

    assert result == {
        "profile": {
            "first_name": "Ada",
            "last_name": "Lovelace",
            "display_name": "Ada Lovelace",
            "age": 32,
            "body_weight_lbs": 140,
            "height_inches": 66,
            "training_goal": "strength",
            "training_experience": "intermediate",
            "limitations": "knee sensitivity",
            "timezone": "America/New_York",
        }
    }
