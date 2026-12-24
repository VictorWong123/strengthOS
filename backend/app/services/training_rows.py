"""Join user-scoped Supabase rows and project the fields exposed by training tools."""

from collections import defaultdict
from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any, TypedDict

Row = dict[str, Any]


class TrainingRow(TypedDict):
    """One set with its visible exercise and the start time of its parent workout."""

    workout_id: str
    started_at: datetime
    exercise: Row
    set: Row


def parse_timestamp(value: str | None) -> datetime | None:
    """Parse Supabase timestamps, assuming UTC for naive values. Invalid dates raise ValueError."""

    if not value:
        return None
    normalized = value.replace("Z", "+00:00")
    parsed = datetime.fromisoformat(normalized)
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def exercise_summary(exercise: Row) -> Row:
    """Expose only catalog fields used by training tools, including nulls for missing entries."""

    return {
        "id": exercise.get("id"),
        "name": exercise.get("name"),
        "equipment": exercise.get("equipment"),
        "primary_muscle": exercise.get("primary_muscle"),
    }


def profile_summary(profile: Row | None) -> Row | None:
    """Allowlist profile fields used for training recommendations."""

    if not profile:
        return None
    return {
        "first_name": profile.get("first_name"),
        "last_name": profile.get("last_name"),
        "display_name": profile.get("display_name"),
        "age": profile.get("age"),
        "body_weight_lbs": profile.get("body_weight_lbs"),
        "height_inches": profile.get("height_inches"),
        "training_goal": profile.get("training_goal"),
        "training_experience": profile.get("training_experience"),
        "limitations": profile.get("limitations"),
    }


def attach_exercises(
    parents: list[Row],
    blocks: list[Row],
    exercises: dict[str, Row],
    *,
    parent_key: str,
    sets: list[Row] | None = None,
) -> None:
    """Attach ordered exercises in place. Workouts include sets, even when empty."""

    sets_by_block: dict[str, list[Row]] = defaultdict(list)
    if sets is not None:
        for set_row in sets:
            sets_by_block[set_row["workout_exercise_id"]].append(set_row)

    by_parent: dict[str, list[Row]] = defaultdict(list)
    for block in blocks:
        exercise = exercise_summary(exercises.get(block["exercise_id"], {}))
        item = {**block, "exercise": exercise}
        if sets is not None:
            item["sets"] = sets_by_block.get(block["id"], [])
        by_parent[block[parent_key]].append(item)
    for parent in parents:
        parent["exercises"] = by_parent.get(parent["id"], [])


def _dated_sets(
    workouts: dict[str, Row], blocks: dict[str, Row], sets: list[Row]
) -> Iterator[tuple[datetime, Row, Row, Row]]:
    """Keep repository order and skip sets without a dated parent workout."""

    for set_row in sets:
        block = blocks.get(set_row["workout_exercise_id"])
        if not block:
            continue
        workout = workouts.get(block["workout_id"])
        if not workout:
            continue
        started_at = parse_timestamp(workout.get("started_at"))
        if started_at:
            yield started_at, workout, block, set_row


def sets_by_date(
    workouts: dict[str, Row], blocks: list[Row], sets: list[Row]
) -> dict[str, list[Row]]:
    """Group matching sets by the workout's own calendar date, preserving ties in source order."""

    by_date: dict[str, list[Row]] = defaultdict(list)
    by_id = {block["id"]: block for block in blocks}
    for started_at, _, _, set_row in _dated_sets(workouts, by_id, sets):
        by_date[started_at.date().isoformat()].append(set_row)
    return by_date


def training_rows(
    workouts: dict[str, Row],
    blocks: dict[str, Row],
    exercises: dict[str, Row],
    sets: list[Row],
) -> list[TrainingRow]:
    """Return dated sets for visible exercises in stable chronological order."""

    rows: list[TrainingRow] = []
    for started_at, workout, block, set_row in _dated_sets(workouts, blocks, sets):
        exercise = exercises.get(block["exercise_id"])
        if exercise:
            rows.append(
                {
                    "workout_id": workout["id"],
                    "started_at": started_at,
                    "exercise": exercise,
                    "set": set_row,
                }
            )
    return sorted(rows, key=lambda row: row["started_at"])
