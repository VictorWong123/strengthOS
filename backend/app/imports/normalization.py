"""Pure normalization functions for workout import payloads."""

import re
import uuid
import hashlib
from datetime import UTC, datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any
from zoneinfo import ZoneInfo

from app.imports.adapters.generic import adapt_generic_workout
from app.imports.adapters.hevy import adapt_hevy_workout
from app.imports.constants import (
    LoggingMode,
    POUNDS_PER_KILOGRAM,
    SetType,
    WEIGHT_PRECISION,
    WeightUnit,
)
from app.imports.exercise_mappings import MAPPED_EXERCISES
from app.imports.fingerprinting import fallback_external_id, generate_workout_fingerprint
from app.imports.schemas import (
    GenericExercise,
    GenericSet,
    GenericWorkout,
    NormalizedExercise,
    NormalizedSet,
    NormalizedWorkout,
)

SOURCE_PATTERN = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$")
HEVY_CSV_TIMEZONE = ZoneInfo("America/New_York")
RESERVED_IMPORT_SOURCES = {"strengthos", "custom", "seed", "exercisedb"}
SET_TYPE_ALIASES = {
    "normal": SetType.WORKING,
    "working": SetType.WORKING,
    "warmup": SetType.WARMUP,
    "failure": SetType.FAILURE,
    "dropset": SetType.DROP,
    "drop": SetType.DROP,
}


def normalize_source(source: str) -> str:
    """Validate a stable, lowercase provider identifier."""

    normalized = source.strip().casefold()
    if not SOURCE_PATTERN.fullmatch(normalized):
        raise ValueError("source must use 1-64 lowercase letters, numbers, underscores, or hyphens")
    if normalized in RESERVED_IMPORT_SOURCES:
        raise ValueError("source is reserved by StrengthOS")
    return normalized


def adapt_workout(source: str, payload: dict[str, Any]) -> GenericWorkout:
    """Choose the narrow provider adapter, falling back to the generic format."""

    if source == "hevy" and "start_time" in payload:
        return adapt_hevy_workout(payload)
    return adapt_generic_workout(payload)


def normalize_timestamp(value: datetime) -> datetime:
    """Return an aware UTC timestamp and reject timezone-free input."""

    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("workout timestamps must include a timezone")
    return value.astimezone(UTC)


def normalize_name(value: str) -> str:
    """Build the exact-match key used for exercise resolution."""

    return " ".join(value.strip().casefold().split())


def convert_weight_to_pounds(value: Decimal | None, unit: WeightUnit) -> Decimal | None:
    """Convert an optional load to pounds with database-compatible precision."""

    if value is None:
        return None
    pounds = value if unit is WeightUnit.POUNDS else value * POUNDS_PER_KILOGRAM
    return pounds.quantize(WEIGHT_PRECISION, rounding=ROUND_HALF_UP)


def normalize_set(item: GenericSet, set_order: int) -> NormalizedSet:
    """Normalize one set and preserve provider-only fields as metadata."""

    set_type = SET_TYPE_ALIASES.get(item.type.strip().casefold())
    if set_type is None:
        raise ValueError(f"Unsupported set type: {item.type}")
    return NormalizedSet(
        set_order=set_order,
        set_type=set_type,
        weight=convert_weight_to_pounds(item.weight, item.weight_unit),
        reps=item.reps,
        duration_seconds=item.duration_seconds,
        assistance_weight=convert_weight_to_pounds(item.assistance_weight, item.weight_unit),
        bodyweight=convert_weight_to_pounds(item.bodyweight, item.weight_unit),
        rpe=item.rpe,
        notes=item.notes,
        metadata=item.provider_metadata,
    )


def infer_logging_mode(exercise: GenericExercise, sets: list[NormalizedSet]) -> LoggingMode:
    """Infer StrengthOS logging behavior when the provider does not specify it."""

    if exercise.logging_mode is not None:
        return exercise.logging_mode
    if any(item.assistance_weight is not None for item in sets):
        return LoggingMode.ASSISTED_BODYWEIGHT
    if sets and all(item.duration_seconds is not None and item.reps is None for item in sets):
        return LoggingMode.DURATION
    if "(weighted)" in exercise.name.casefold():
        return LoggingMode.WEIGHTED_BODYWEIGHT
    if sets and all(item.weight is None for item in sets):
        return LoggingMode.BODYWEIGHT_REPS
    return LoggingMode.WEIGHT_REPS


def normalize_exercise(
    item: GenericExercise,
    exercise_order: int,
    *,
    source: str,
    workout_external_id: str,
) -> NormalizedExercise:
    """Normalize one ordered exercise occurrence and its sets."""

    sets = [normalize_set(value, index) for index, value in enumerate(item.sets)]
    mapped_source, mapped_external_id = MAPPED_EXERCISES.get(item.name, (None, None))
    superset_group = None
    if item.superset_id is not None:
        superset_group = str(
            uuid.uuid5(
                uuid.NAMESPACE_URL,
                f"strengthos:{source}:{workout_external_id}:superset:{item.superset_id}",
            )
        )
    metadata = dict(item.provider_metadata)
    metadata["exercise_order"] = exercise_order
    return NormalizedExercise(
        external_id=item.external_id,
        name=item.name.strip(),
        normalized_name=normalize_name(item.name),
        notes=item.notes,
        logging_mode=infer_logging_mode(item, sets),
        superset_group=superset_group,
        mapped_source=mapped_source,
        mapped_external_id=mapped_external_id,
        metadata=metadata,
        sets=sets,
    )


def normalize_workout(source: str, payload: dict[str, Any]) -> NormalizedWorkout:
    """Validate and normalize one provider or generic workout payload."""

    generic = adapt_workout(source, payload)
    started_at = normalize_timestamp(generic.started_at)
    completed_at = normalize_timestamp(generic.completed_at)
    supplied_external_id = bool(generic.external_id and generic.external_id.strip())
    external_id = (
        generic.external_id.strip()
        if supplied_external_id and generic.external_id
        else fallback_external_id(source, started_at.isoformat(), generic.name)
    )
    exercises = [
        normalize_exercise(
            value,
            index,
            source=source,
            workout_external_id=external_id,
        )
        for index, value in enumerate(generic.exercises)
    ]
    metadata = dict(generic.provider_metadata)
    metadata.pop("legacy_external_id", None)
    if source == "hevy":
        legacy_started_at = started_at.astimezone(HEVY_CSV_TIMEZONE).replace(
            second=0, microsecond=0
        )
        legacy_value = f"{legacy_started_at.isoformat()}:{generic.name.strip()}"
        metadata["legacy_external_id"] = hashlib.sha256(legacy_value.encode()).hexdigest()[:32]
    workout = NormalizedWorkout(
        source=source,
        external_id=external_id,
        supplied_external_id=supplied_external_id,
        name=generic.name.strip(),
        started_at=started_at,
        completed_at=completed_at,
        duration_seconds=int((completed_at - started_at).total_seconds()),
        notes=generic.notes,
        fingerprint="pending",
        metadata=metadata,
        exercises=exercises,
    )
    return workout.model_copy(update={"fingerprint": generate_workout_fingerprint(workout)})
