"""Orchestration for validated, idempotent workout imports."""

import json
from decimal import InvalidOperation
from typing import Any

import httpx
from pydantic import ValidationError

from app.auth.dependencies import AuthenticatedUser
from app.config import Settings
from app.imports.constants import (
    DUPLICATE_TIME_TOLERANCE_SECONDS,
    ImportReason,
    ImportStatus,
    MAX_IMPORT_BATCH_SIZE,
    MAX_IMPORT_REQUEST_BYTES,
)
from app.imports.normalization import normalize_source, normalize_workout
from app.imports.schemas import ImportBatchResult, ImportWorkoutResult, NormalizedWorkout
from app.repositories.workout_import import WorkoutImportRepository

RESERVED_IDENTITY_KEY = "user_id"


class WorkoutImportService:
    """Authorize one client and import each submitted workout independently."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    async def import_workouts(
        self,
        user: AuthenticatedUser,
        source: str,
        workouts: list[Any],
        *,
        dry_run: bool,
    ) -> dict[str, Any]:
        """Normalize a bounded batch and return per-workout results."""

        normalized_source = normalize_source(source)
        if not workouts:
            raise ValueError("At least one workout is required.")
        if len(workouts) > MAX_IMPORT_BATCH_SIZE:
            raise ValueError(f"A maximum of {MAX_IMPORT_BATCH_SIZE} workouts is allowed per call.")
        try:
            payload_bytes = len(json.dumps(workouts, separators=(",", ":")).encode())
        except (TypeError, ValueError) as exc:
            raise ValueError("Workout payload must contain JSON values.") from exc
        if payload_bytes > MAX_IMPORT_REQUEST_BYTES:
            raise ValueError(f"Workout payload exceeds {MAX_IMPORT_REQUEST_BYTES} bytes.")
        if user.client_id is None:
            raise PermissionError("Workout imports require an OAuth client connection.")

        async with WorkoutImportRepository(self._settings) as repository:
            if not await repository.can_client_import(user.id, user.client_id):
                raise PermissionError(
                    "Workout import access is disabled for this connected AI app. "
                    "Enable it in StrengthOS Profile settings."
                )
            results = []
            accepted_workouts: list[NormalizedWorkout] = []
            for payload in workouts:
                result, accepted = await self._process_workout(
                    repository,
                    user.id,
                    normalized_source,
                    payload,
                    accepted_workouts,
                    dry_run=dry_run,
                )
                results.append(result)
                if accepted is not None:
                    accepted_workouts.append(accepted)
        return summarize_import_results(normalized_source, dry_run, results).model_dump(mode="json")

    async def _process_workout(
        self,
        repository: WorkoutImportRepository,
        user_id: str,
        source: str,
        payload: Any,
        accepted_workouts: list[NormalizedWorkout],
        *,
        dry_run: bool,
    ) -> tuple[ImportWorkoutResult, NormalizedWorkout | None]:
        """Process one workout so invalid siblings do not abort the batch."""

        external_id = (
            payload.get("external_id") or payload.get("id") if isinstance(payload, dict) else None
        )
        try:
            if not isinstance(payload, dict):
                raise ValueError("Workout must be an object.")
            if contains_reserved_identity_key(payload):
                raise ValueError("Workout payloads must not contain user_id.")
            normalized = normalize_workout(source, payload)
        except (InvalidOperation, TypeError, ValueError, ValidationError):
            return ImportWorkoutResult(
                external_id=str(external_id) if external_id is not None else None,
                status=ImportStatus.FAILED,
                reason=ImportReason.INVALID_WORKOUT,
                message="Workout payload failed validation.",
            ), None
        in_batch_result = classify_incoming_duplicate(normalized, accepted_workouts)
        if in_batch_result is not None:
            return in_batch_result, None
        try:
            raw_result = await repository.import_workout(user_id, normalized, dry_run=dry_run)
            result = result_from_database(normalized, raw_result)
            accepted = (
                normalized
                if result.status in {ImportStatus.IMPORTED, ImportStatus.WOULD_IMPORT}
                else None
            )
            return result, accepted
        except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
            return ImportWorkoutResult(
                external_id=normalized.external_id,
                started_at=normalized.started_at,
                status=ImportStatus.FAILED,
                reason=ImportReason.IMPORT_FAILED,
                message=type(exc).__name__,
            ), None


def classify_incoming_duplicate(
    workout: NormalizedWorkout,
    accepted_workouts: list[NormalizedWorkout],
) -> ImportWorkoutResult | None:
    """Apply database-equivalent rules to earlier new workouts in the same batch."""

    if any(item.external_id == workout.external_id for item in accepted_workouts):
        return incoming_match_result(
            workout, ImportStatus.SKIPPED, ImportReason.DUPLICATE_EXTERNAL_ID
        )
    overlaps = [
        item
        for item in accepted_workouts
        if item.started_at < workout.completed_at and workout.started_at < item.completed_at
    ]
    if len(overlaps) > 1:
        return incoming_match_result(workout, ImportStatus.CONFLICT, ImportReason.MULTIPLE_MATCHES)
    if not overlaps:
        return None
    candidate = overlaps[0]
    close_start = (
        abs((candidate.started_at - workout.started_at).total_seconds())
        <= DUPLICATE_TIME_TOLERANCE_SECONDS
    )
    close_end = (
        abs((candidate.completed_at - workout.completed_at).total_seconds())
        <= DUPLICATE_TIME_TOLERANCE_SECONDS
    )
    if close_start and close_end:
        return incoming_match_result(workout, ImportStatus.SKIPPED, ImportReason.DUPLICATE_TIME)
    if candidate.fingerprint == workout.fingerprint:
        return incoming_match_result(
            workout, ImportStatus.SKIPPED, ImportReason.DUPLICATE_FINGERPRINT
        )
    return incoming_match_result(workout, ImportStatus.CONFLICT, ImportReason.OVERLAPPING_WORKOUT)


def incoming_match_result(
    workout: NormalizedWorkout,
    status: ImportStatus,
    reason: ImportReason,
) -> ImportWorkoutResult:
    """Create a result for a match found before the database call."""

    return ImportWorkoutResult(
        external_id=workout.external_id,
        started_at=workout.started_at,
        status=status,
        reason=reason,
    )


def contains_reserved_identity_key(value: Any) -> bool:
    """Reject any client-supplied user identity, including nested values."""

    if isinstance(value, dict):
        return RESERVED_IDENTITY_KEY in value or any(
            contains_reserved_identity_key(item) for item in value.values()
        )
    if isinstance(value, list):
        return any(contains_reserved_identity_key(item) for item in value)
    return False


def result_from_database(
    workout: NormalizedWorkout,
    result: dict[str, Any],
) -> ImportWorkoutResult:
    """Validate the small, trusted result returned by the import RPC."""

    return ImportWorkoutResult(
        external_id=workout.external_id,
        started_at=workout.started_at,
        status=ImportStatus(result["status"]),
        reason=ImportReason(result["reason"]),
        workout_id=str(result["workout_id"]) if result.get("workout_id") else None,
        matching_workout_ids=[str(value) for value in result.get("matching_workout_ids", [])],
        exercises_imported=int(result.get("exercises_imported", 0)),
        sets_imported=int(result.get("sets_imported", 0)),
    )


def summarize_import_results(
    source: str,
    dry_run: bool,
    results: list[ImportWorkoutResult],
) -> ImportBatchResult:
    """Aggregate stable counts without hiding individual outcomes."""

    def count(status: ImportStatus) -> int:
        return sum(item.status is status for item in results)

    duplicates = sum(item.status is ImportStatus.SKIPPED for item in results)
    return ImportBatchResult(
        source=source,
        dry_run=dry_run,
        received=len(results),
        imported=count(ImportStatus.IMPORTED),
        would_import=count(ImportStatus.WOULD_IMPORT),
        duplicates_skipped=duplicates,
        conflicts_skipped=count(ImportStatus.CONFLICT),
        failed=count(ImportStatus.FAILED),
        exercises_imported=sum(item.exercises_imported for item in results),
        sets_imported=sum(item.sets_imported for item in results),
        results=results,
    )
