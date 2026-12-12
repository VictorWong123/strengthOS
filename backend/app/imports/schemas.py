"""Typed external and normalized schemas for workout imports."""

from datetime import datetime
from decimal import Decimal
import json
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.imports.constants import (
    ImportReason,
    ImportStatus,
    LoggingMode,
    MAX_EXTERNAL_ID_LENGTH,
    MAX_EXERCISES_PER_WORKOUT,
    MAX_METADATA_BYTES,
    MAX_NOTES_LENGTH,
    MAX_SETS_PER_EXERCISE,
    SetType,
    WeightUnit,
)


class GenericSet(BaseModel):
    """One set in the provider-neutral MCP input format."""

    model_config = ConfigDict(extra="ignore")
    type: str = "working"
    weight: Decimal | None = Field(default=None, ge=0)
    weight_unit: WeightUnit = WeightUnit.POUNDS
    reps: int | None = Field(default=None, ge=0)
    duration_seconds: int | None = Field(default=None, ge=0)
    assistance_weight: Decimal | None = Field(default=None, ge=0)
    bodyweight: Decimal | None = Field(default=None, ge=0)
    rpe: Decimal | None = Field(default=None, ge=1, le=10)
    notes: str | None = Field(default=None, max_length=MAX_NOTES_LENGTH)
    provider_metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("provider_metadata")
    @classmethod
    def metadata_is_bounded(cls, value: dict[str, Any]) -> dict[str, Any]:
        return validate_metadata(value)

    @model_validator(mode="after")
    def validate_performance(self) -> "GenericSet":
        if all(
            value is None
            for value in (
                self.weight,
                self.reps,
                self.duration_seconds,
                self.assistance_weight,
                self.bodyweight,
            )
        ):
            raise ValueError("a set must contain a load, repetitions, or duration")
        return self


class GenericExercise(BaseModel):
    """One ordered exercise occurrence in a generic workout."""

    model_config = ConfigDict(extra="ignore")
    external_id: str | None = Field(default=None, max_length=MAX_EXTERNAL_ID_LENGTH)
    name: str = Field(min_length=1, max_length=300)
    notes: str | None = Field(default=None, max_length=MAX_NOTES_LENGTH)
    superset_id: str | int | None = None
    logging_mode: LoggingMode | None = None
    sets: list[GenericSet] = Field(min_length=1, max_length=MAX_SETS_PER_EXERCISE)
    provider_metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("provider_metadata")
    @classmethod
    def metadata_is_bounded(cls, value: dict[str, Any]) -> dict[str, Any]:
        return validate_metadata(value)


class GenericWorkout(BaseModel):
    """Provider-neutral workout accepted by the import service."""

    model_config = ConfigDict(extra="ignore")
    external_id: str | None = Field(default=None, max_length=MAX_EXTERNAL_ID_LENGTH)
    name: str = Field(min_length=1, max_length=300)
    started_at: datetime
    completed_at: datetime
    notes: str | None = Field(default=None, max_length=MAX_NOTES_LENGTH)
    exercises: list[GenericExercise] = Field(min_length=1, max_length=MAX_EXERCISES_PER_WORKOUT)
    provider_metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("provider_metadata")
    @classmethod
    def metadata_is_bounded(cls, value: dict[str, Any]) -> dict[str, Any]:
        return validate_metadata(value)

    @model_validator(mode="after")
    def validate_interval(self) -> "GenericWorkout":
        """Require a completed workout with a positive duration."""

        if (
            self.started_at.tzinfo is None
            or self.started_at.utcoffset() is None
            or self.completed_at.tzinfo is None
            or self.completed_at.utcoffset() is None
        ):
            raise ValueError("workout timestamps must include a timezone")
        if self.completed_at <= self.started_at:
            raise ValueError("completed_at must be after started_at")
        return self


class NormalizedSet(BaseModel):
    """Canonical set stored by StrengthOS."""

    set_order: int
    set_type: SetType
    weight: Decimal | None = None
    reps: int | None = None
    duration_seconds: int | None = None
    assistance_weight: Decimal | None = None
    bodyweight: Decimal | None = None
    rpe: Decimal | None = None
    notes: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class NormalizedExercise(BaseModel):
    """Canonical exercise occurrence stored by StrengthOS."""

    external_id: str | None
    name: str
    normalized_name: str
    notes: str | None
    logging_mode: LoggingMode
    superset_group: str | None
    mapped_source: str | None
    mapped_external_id: str | None
    metadata: dict[str, Any] = Field(default_factory=dict)
    sets: list[NormalizedSet]


class NormalizedWorkout(BaseModel):
    """Canonical workout passed to the atomic database function."""

    source: str
    external_id: str
    supplied_external_id: bool
    name: str
    started_at: datetime
    completed_at: datetime
    duration_seconds: int
    notes: str | None
    fingerprint: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    exercises: list[NormalizedExercise]


class ImportWorkoutResult(BaseModel):
    """Machine-readable result for one submitted workout."""

    external_id: str | None
    started_at: datetime | None = None
    status: ImportStatus
    reason: ImportReason
    workout_id: str | None = None
    matching_workout_ids: list[str] = Field(default_factory=list)
    exercises_imported: int = 0
    sets_imported: int = 0
    message: str | None = None


class ImportBatchResult(BaseModel):
    """Aggregate MCP import response."""

    source: str
    dry_run: bool
    received: int
    imported: int
    would_import: int
    duplicates_skipped: int
    conflicts_skipped: int
    failed: int
    exercises_imported: int
    sets_imported: int
    results: list[ImportWorkoutResult]

    @field_validator("source")
    @classmethod
    def source_is_normalized(cls, value: str) -> str:
        if not value or value != value.strip().casefold():
            raise ValueError("source must be lowercase and trimmed")
        return value


def validate_metadata(value: dict[str, Any]) -> dict[str, Any]:
    """Require JSON metadata to stay small and serializable."""

    try:
        encoded = json.dumps(value, separators=(",", ":"), allow_nan=False).encode()
    except (TypeError, ValueError) as exc:
        raise ValueError("provider_metadata must contain JSON values") from exc
    if len(encoded) > MAX_METADATA_BYTES:
        raise ValueError(f"provider_metadata must not exceed {MAX_METADATA_BYTES} bytes")
    return value
