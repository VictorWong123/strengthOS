"""Adapter for the provider-neutral workout input format."""

from typing import Any

from app.imports.schemas import GenericWorkout


def adapt_generic_workout(payload: dict[str, Any]) -> GenericWorkout:
    """Validate one provider-neutral workout payload."""

    return GenericWorkout.model_validate(payload)
