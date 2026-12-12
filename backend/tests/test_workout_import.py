import base64
import json
from decimal import Decimal

import pytest

from app.auth.dependencies import AuthenticatedUser, InvalidTokenClaims, token_client_id
from app.config import Settings
from app.imports.constants import ImportStatus, MAX_IMPORT_REQUEST_BYTES
from app.imports.normalization import normalize_workout
from app.repositories.supabase_training import FOREIGN_KEY_BATCH_SIZE, TrainingRepository
from app.services import workout_import as import_module
from app.services.workout_import import WorkoutImportService, contains_reserved_identity_key


def generic_workout(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "external_id": "workout-1",
        "name": "Push Day",
        "started_at": "2026-12-10T17:00:00-05:00",
        "completed_at": "2026-12-10T18:00:00-05:00",
        "exercises": [
            {
                "external_id": "bench",
                "name": "Bench Press (Barbell)",
                "sets": [{"type": "working", "weight": 100, "weight_unit": "kg", "reps": 8}],
            }
        ],
    }
    payload.update(overrides)
    return payload


def test_generic_workout_normalizes_units_and_provider_identity() -> None:
    workout = normalize_workout("tracker", generic_workout())

    assert workout.started_at.isoformat() == "2026-12-10T22:00:00+00:00"
    assert workout.exercises[0].sets[0].weight == Decimal("220.46")
    assert workout.exercises[0].mapped_external_id == "seed-barbell-bench-press"


def test_native_hevy_workout_uses_generic_model() -> None:
    workout = normalize_workout(
        "hevy",
        {
            "id": "hevy-1",
            "title": "Timed",
            "start_time": "2026-12-10T22:00:00Z",
            "end_time": "2026-12-10T22:30:00Z",
            "exercises": [
                {
                    "exercise_template_id": "hold",
                    "title": "Plank",
                    "sets": [{"type": "normal", "duration_seconds": 45}],
                }
            ],
        },
    )

    assert workout.external_id == "hevy-1"
    assert workout.exercises[0].logging_mode.value == "duration"
    assert workout.exercises[0].sets[0].set_type.value == "working"


def test_content_fingerprint_ignores_provider_identity_and_timestamps() -> None:
    first = normalize_workout("first", generic_workout())
    second = normalize_workout(
        "second",
        generic_workout(
            external_id="other-id",
            started_at="2026-12-10T22:02:00Z",
            completed_at="2026-12-10T23:02:00Z",
        ),
    )

    assert first.fingerprint == second.fingerprint


@pytest.mark.parametrize(
    "payload",
    [
        generic_workout(exercises=[]),
        generic_workout(exercises=[{"name": "Bench", "sets": []}]),
        generic_workout(exercises=[{"name": "Bench", "sets": [{}]}]),
        generic_workout(completed_at="2026-12-10T18:00:00"),
    ],
)
def test_malformed_workouts_are_rejected(payload: dict[str, object]) -> None:
    with pytest.raises(ValueError):
        normalize_workout("tracker", payload)


def test_nested_user_id_is_rejected() -> None:
    assert contains_reserved_identity_key({"exercises": [{"metadata": {"user_id": "forged"}}]})


def test_verified_token_client_id_parser() -> None:
    client_id = "10000000-0000-4000-8000-000000000001"
    claims = (
        base64.urlsafe_b64encode(json.dumps({"client_id": client_id}).encode()).decode().rstrip("=")
    )
    direct_claims = (
        base64.urlsafe_b64encode(json.dumps({"sub": "user-1"}).encode()).decode().rstrip("=")
    )

    assert token_client_id(f"header.{claims}.signature") == client_id
    assert token_client_id(f"header.{direct_claims}.signature") is None
    with pytest.raises(InvalidTokenClaims):
        token_client_id("invalid")


class FakeImportRepository:
    allowed = True
    calls: list[object] = []

    def __init__(self, _settings: Settings) -> None:
        pass

    async def __aenter__(self) -> "FakeImportRepository":
        return self

    async def __aexit__(self, *_exc_info: object) -> None:
        pass

    async def can_client_import(self, _user_id: str, _client_id: str) -> bool:
        return self.allowed

    async def import_workout(
        self, _user_id: str, workout: object, *, dry_run: bool
    ) -> dict[str, object]:
        self.calls.append(workout)
        return {
            "status": "would_import" if dry_run else "imported",
            "reason": "dry_run" if dry_run else "imported",
            "exercises_imported": 1,
            "sets_imported": 1,
        }


@pytest.mark.asyncio
async def test_invalid_workout_does_not_fail_valid_sibling(monkeypatch: pytest.MonkeyPatch) -> None:
    FakeImportRepository.allowed = True
    FakeImportRepository.calls = []
    monkeypatch.setattr(import_module, "WorkoutImportRepository", FakeImportRepository)
    service = WorkoutImportService(Settings(_env_file=None))

    result = await service.import_workouts(
        AuthenticatedUser(id="user-1", client_id="client-1"),
        "tracker",
        [None, generic_workout()],
        dry_run=True,
    )

    assert result["received"] == 2
    assert result["failed"] == 1
    assert result["would_import"] == 1
    assert len(FakeImportRepository.calls) == 1


@pytest.mark.asyncio
async def test_dry_run_detects_duplicates_within_batch(monkeypatch: pytest.MonkeyPatch) -> None:
    FakeImportRepository.allowed = True
    FakeImportRepository.calls = []
    monkeypatch.setattr(import_module, "WorkoutImportRepository", FakeImportRepository)
    service = WorkoutImportService(Settings(_env_file=None))

    result = await service.import_workouts(
        AuthenticatedUser(id="user-1", client_id="client-1"),
        "tracker",
        [generic_workout(), generic_workout()],
        dry_run=True,
    )

    assert result["would_import"] == 1
    assert result["duplicates_skipped"] == 1
    assert len(FakeImportRepository.calls) == 1


@pytest.mark.asyncio
async def test_oversized_batch_is_rejected_before_database_access(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    FakeImportRepository.allowed = True
    FakeImportRepository.calls = []
    monkeypatch.setattr(import_module, "WorkoutImportRepository", FakeImportRepository)
    service = WorkoutImportService(Settings(_env_file=None))

    with pytest.raises(ValueError, match="exceeds"):
        await service.import_workouts(
            AuthenticatedUser(id="user-1", client_id="client-1"),
            "tracker",
            [generic_workout(notes="x" * (MAX_IMPORT_REQUEST_BYTES + 1))],
            dry_run=False,
        )

    assert FakeImportRepository.calls == []


@pytest.mark.asyncio
async def test_import_requires_explicit_client_permission(monkeypatch: pytest.MonkeyPatch) -> None:
    FakeImportRepository.allowed = False
    monkeypatch.setattr(import_module, "WorkoutImportRepository", FakeImportRepository)
    service = WorkoutImportService(Settings(_env_file=None))

    with pytest.raises(PermissionError, match="disabled"):
        await service.import_workouts(
            AuthenticatedUser(id="user-1", client_id="client-1"),
            "tracker",
            [generic_workout()],
            dry_run=False,
        )


def test_result_status_values_are_stable() -> None:
    assert ImportStatus.IMPORTED.value == "imported"


class FakeChildSupabase:
    def __init__(self) -> None:
        self.calls: list[dict[str, object]] = []

    async def select_all(self, table: str, **kwargs: object) -> list[dict[str, object]]:
        self.calls.append({"table": table, **kwargs})
        return []


@pytest.mark.asyncio
async def test_training_children_are_loaded_in_stably_ordered_batches() -> None:
    repository = TrainingRepository(Settings(_env_file=None))
    fake = FakeChildSupabase()
    repository._supabase = fake  # type: ignore[attr-defined]
    ids = [f"id-{index}" for index in range(FOREIGN_KEY_BATCH_SIZE * 2 + 1)]

    await repository.get_sets_by_workout_exercises(ids)

    assert len(fake.calls) == 3
    assert fake.calls[0]["order"] == "set_order.asc,id.asc"
    assert len(fake.calls[0]["in_filters"]["workout_exercise_id"]) == FOREIGN_KEY_BATCH_SIZE  # type: ignore[index]
