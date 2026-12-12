"""Adapter for workouts returned by the Hevy MCP server."""

from typing import Any

from app.imports.schemas import GenericWorkout

HEVY_SET_TYPE_MAP = {
    "normal": "working",
    "warmup": "warmup",
    "failure": "failure",
    "dropset": "drop",
}


def adapt_hevy_workout(payload: dict[str, Any]) -> GenericWorkout:
    """Translate and validate one native Hevy MCP workout payload."""

    exercise_payloads = payload.get("exercises", [])
    if not isinstance(exercise_payloads, list):
        raise ValueError("Hevy exercises must be an array.")
    exercises = [
        adapt_hevy_exercise(require_object(item, "exercise")) for item in exercise_payloads
    ]
    generic = {
        "external_id": payload.get("id"),
        "name": payload.get("title"),
        "started_at": payload.get("start_time"),
        "completed_at": payload.get("end_time"),
        "notes": payload.get("description"),
        "exercises": exercises,
        "provider_metadata": {
            "created_at": payload.get("created_at"),
            "updated_at": payload.get("updated_at"),
            "routine_id": payload.get("routine_id"),
        },
    }
    return GenericWorkout.model_validate(generic)


def adapt_hevy_exercise(payload: dict[str, Any]) -> dict[str, Any]:
    """Translate one native Hevy exercise occurrence."""

    set_payloads = payload.get("sets", [])
    if not isinstance(set_payloads, list):
        raise ValueError("Hevy sets must be an array.")
    return {
        "external_id": payload.get("exercise_template_id"),
        "name": payload.get("title"),
        "notes": payload.get("notes"),
        "superset_id": payload.get("superset_id"),
        "sets": [adapt_hevy_set(require_object(item, "set")) for item in set_payloads],
        "provider_metadata": {"index": payload.get("index")},
    }


def adapt_hevy_set(payload: dict[str, Any]) -> dict[str, Any]:
    """Translate one native Hevy set without discarding unsupported metrics."""

    return {
        "type": HEVY_SET_TYPE_MAP.get(str(payload.get("type", "")).casefold(), payload.get("type")),
        "weight": payload.get("weight_kg"),
        "weight_unit": "kg",
        "reps": payload.get("reps"),
        "duration_seconds": payload.get("duration_seconds"),
        "rpe": payload.get("rpe"),
        "provider_metadata": {
            "index": payload.get("index"),
            "distance_meters": payload.get("distance_meters"),
            "custom_metric": payload.get("custom_metric"),
        },
    }


def require_object(value: Any, label: str) -> dict[str, Any]:
    """Return one Hevy object with a concise validation error."""

    if not isinstance(value, dict):
        raise ValueError(f"Hevy {label} must be an object.")
    return value
