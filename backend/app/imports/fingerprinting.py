"""Deterministic identities for provider-neutral workout imports."""

import hashlib
import json
from typing import Any

from app.imports.constants import FINGERPRINT_VERSION
from app.imports.schemas import NormalizedWorkout


def canonical_workout_payload(workout: NormalizedWorkout) -> dict[str, Any]:
    """Return stable workout content used for duplicate fingerprints."""

    superset_indexes: dict[str, int] = {}
    exercises = []
    for exercise in workout.exercises:
        superset_index = None
        if exercise.superset_group is not None:
            superset_index = superset_indexes.setdefault(
                exercise.superset_group, len(superset_indexes)
            )
        exercises.append(
            {
                "normalized_name": exercise.normalized_name,
                "superset_index": superset_index,
                "sets": [
                    item.model_dump(
                        mode="json",
                        include={
                            "set_type",
                            "weight",
                            "reps",
                            "duration_seconds",
                            "assistance_weight",
                            "bodyweight",
                            "rpe",
                        },
                    )
                    for item in exercise.sets
                ],
            }
        )
    return {"version": FINGERPRINT_VERSION, "exercises": exercises}


def generate_workout_fingerprint(workout: NormalizedWorkout) -> str:
    """Hash canonical workout content for retry and cross-provider matching."""

    encoded = json.dumps(
        canonical_workout_payload(workout), sort_keys=True, separators=(",", ":")
    ).encode()
    return hashlib.sha256(encoded).hexdigest()


def fallback_external_id(source: str, started_at_iso: str, name: str) -> str:
    """Create a stable source-scoped identifier when a provider supplies none."""

    value = f"{source}\x1f{started_at_iso}\x1f{name.strip().casefold()}"
    return f"generated-{hashlib.sha256(value.encode()).hexdigest()}"
