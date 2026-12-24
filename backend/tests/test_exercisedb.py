"""Regression tests for public catalog data and private provider credentials."""

import asyncio
import base64
from pathlib import Path

import httpx
import pytest
import respx
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.auth.dependencies import AuthenticatedUser, get_authenticated_user
from app.config import Settings
from app.providers import exercisedb_client
from app.providers.exercisedb import ExerciseDBProvider
from app.routers import exercise_images
from app.services.exercise_sync import exercise_to_row, sync_catalog

IMAGE_URL = "https://exercisedb.p.rapidapi.com/image"
GIF = base64.b64decode("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==")


@pytest.fixture
def settings(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Settings:
    settings = Settings(
        _env_file=None,
        exercise_api_provider="exercisedb",
        exercise_api_key=SecretStr("provider-test-key"),
        supabase_url="https://catalog.example.invalid",
        supabase_service_role_key=SecretStr("service-test-key"),
    )
    monkeypatch.setattr(exercise_images, "get_settings", lambda: settings)
    monkeypatch.setattr(exercise_images, "IMAGE_CACHE_DIR", tmp_path)
    return settings


def test_catalog_supports_lists_and_single_steps_and_omits_untrusted_urls(settings: Settings) -> None:
    provider = ExerciseDBProvider(settings)
    exercise = provider._normalize({
        "exerciseId": "0047", "name": "barbell incline bench press",
        "equipments": ["barbell"], "targetMuscles": ["pectorals"],
        "secondaryMuscles": "triceps", "bodyParts": ["chest"],
        "instructions": " Set up an incline bench. ",
        "imageUrl": "https://example.invalid/private?token=hidden",
        "videoUrl": "https://example.invalid/private?token=hidden",
    })
    row = exercise_to_row(exercise, provider.source)
    assert row["instructions"] == ["Set up an incline bench."]
    assert row["secondary_muscles"] == ["Triceps"]
    assert (row["equipment"], row["body_part"], row["primary_muscle"]) == (
        "Barbell", "Chest", "Pectorals"
    )
    assert row["image_url"] == row["thumbnail_url"] == "/api/exercise-images/0047?resolution=180"
    assert "hidden" not in str(row)
    with pytest.raises(ValueError):
        provider._normalize({"id": "0047?token=hidden", "name": "unsafe"})


def test_partial_upsert_preserves_stored_instructions_and_labels(settings: Settings) -> None:
    provider = ExerciseDBProvider(settings)
    exercise = provider._normalize({
        "id": "0047", "name": "barbell incline bench press",
        "instructions": [None, " "], "bodyParts": [], "equipments": [],
    })
    row = exercise_to_row(exercise, provider.source)
    assert not {"id", "instructions", "primary_muscle", "body_part", "equipment"} & row.keys()


@pytest.mark.asyncio
async def test_sync_skips_private_payloads_and_keeps_record_links(settings: Settings) -> None:
    root = "https://catalog.example.invalid/rest/v1"
    with respx.mock as mock:
        mock.post(root + "/exercise_sync_runs").respond(201, json=[{"id": "run"}])
        mock.patch(root + "/exercise_sync_runs").respond(204)
        mock.get("https://exercisedb.p.rapidapi.com/exercises").mock(side_effect=[
            httpx.Response(200, json=[
                {"id": "0047", "name": "incline bench", "target": "pectorals",
                 "equipment": "barbell", "bodyPart": "chest", "instructions": ["First.", "Next."]},
                {"id": "broken", "private": "never-store-this"},
            ]),
            httpx.Response(200, json=[]),
        ])
        upsert = mock.post(root + "/exercises", params={"on_conflict": "source,external_id"})
        upsert.respond(201, json=[{"id": "existing-id"}])
        aliases = mock.post(root + "/exercise_aliases").respond(201, json=[])
        failures = mock.post(root + "/exercise_sync_failures").respond(201, json=[{"id": "error"}])
        result = await sync_catalog(settings)
        assert result.upserted_count == result.failed_count == 1
        assert b'Pectorals' in upsert.calls.last.request.content
        assert b'existing-id' in aliases.calls.last.request.content
        assert b'never-store-this' not in failures.calls.last.request.content
        assert b'payload' not in failures.calls.last.request.content


def test_only_first_party_app_sessions_can_use_even_a_cached_image(settings: Settings) -> None:
    app = FastAPI()
    app.include_router(exercise_images.router)
    exercise_images.write_cached_image("0047", "180", GIF, "image/gif")
    with TestClient(app) as client:
        assert client.get("/exercise-images/0047").status_code == 401
        app.dependency_overrides[get_authenticated_user] = lambda: AuthenticatedUser("user", client_id="third-party")
        assert client.get("/exercise-images/0047").status_code == 403
        app.dependency_overrides[get_authenticated_user] = lambda: AuthenticatedUser("user")
        assert client.get("/exercise-images/0047").content == GIF


@pytest.mark.asyncio
@pytest.mark.parametrize("kind, body", [
    ("text/html", b"<html>Unauthorized</html>"),
    ("image/gif", b'{"message":"service unavailable"}'),
    ("image/gif", b"GIF89a"),
    ("image/svg+xml", b"<svg xmlns='http://www.w3.org/2000/svg'/>"),
    ("image/png", GIF),
])
async def test_bad_responses_never_enter_cache(settings: Settings, kind: str, body: bytes) -> None:
    with respx.mock as mock:
        mock.get(IMAGE_URL).respond(200, content=body, headers={"content-type": kind})
        with pytest.raises(HTTPException) as error:
            await exercise_images.get_exercise_image("0047", "180")
        assert error.value.status_code == 502
        assert exercise_images.read_cached_image("0047", "180") is None


@pytest.mark.asyncio
async def test_corrupt_cached_data_is_replaced_once_for_concurrent_requests(settings: Settings) -> None:
    exercise_images._cache_path("0047", "180").write_bytes(b"<html>stale</html>")
    with respx.mock as mock:
        request = mock.get(IMAGE_URL).respond(200, content=GIF)
        responses = await asyncio.gather(*(
            exercise_images.get_exercise_image("0047", "180") for _ in range(3)
        ))
        assert request.call_count == 1
        assert all(response.body == GIF for response in responses)


@pytest.mark.asyncio
async def test_oversized_image_is_rejected(settings: Settings, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(exercisedb_client, "MAX_IMAGE_BYTES", len(GIF) - 1)
    with respx.mock as mock:
        mock.get(IMAGE_URL).respond(200, content=GIF)
        with pytest.raises(HTTPException) as error:
            await exercise_images.get_exercise_image("0047", "180")
        assert error.value.status_code == 502


@pytest.mark.parametrize("base", ["http://exercisedb.p.rapidapi.com", "https://untrusted.invalid"])
def test_mismatched_provider_endpoint_rejected_before_sending_keys(settings: Settings, base: str) -> None:
    settings.exercise_api_base_url = base
    with pytest.raises(ValueError, match="matching HTTPS"):
        ExerciseDBProvider(settings)
