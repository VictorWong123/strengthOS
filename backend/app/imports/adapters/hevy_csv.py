"""Read and validate a Hevy CSV export without generating or running database commands."""

from __future__ import annotations

import csv
import hashlib
import json
import math
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from app.imports.constants import HEVY_SET_TYPES

TIMEZONE = ZoneInfo("America/New_York")


@dataclass(frozen=True)
class ExerciseBlock:
    """One contiguous exercise occurrence inside a workout."""

    title: str
    notes: str
    superset_id: str
    rows: tuple[dict[str, str], ...]


@dataclass(frozen=True)
class HevyWorkout:
    """Validated source workout with ordered exercise blocks."""

    title: str
    started_at: datetime
    ended_at: datetime
    description: str
    blocks: tuple[ExerciseBlock, ...]
    payload_hash: str


_REQUIRED_FIELDS = frozenset(
    {
        "title",
        "start_time",
        "end_time",
        "description",
        "exercise_title",
        "superset_id",
        "exercise_notes",
        "set_index",
        "set_type",
        "weight_lbs",
        "reps",
        "duration_seconds",
        "rpe",
    }
)


def parse_hevy_csv(path: Path) -> list[HevyWorkout]:
    """Parse export rows while preserving source order and repeated blocks."""

    with path.open(newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))
    if not rows or not _REQUIRED_FIELDS.issubset(rows[0]):
        raise ValueError("CSV does not match the supported Hevy export columns.")

    grouped: dict[tuple[str, str, str], list[dict[str, str]]] = {}
    for row in rows:
        validate_row(row)
        key = (row["title"], row["start_time"], row["end_time"])
        grouped.setdefault(key, []).append(row)

    workouts: list[HevyWorkout] = []
    for (title, start, end), workout_rows in grouped.items():
        blocks = _exercise_blocks(workout_rows)
        canonical = json.dumps(workout_rows, sort_keys=True, separators=(",", ":"))
        started_at = parse_local_time(start)
        ended_at = parse_local_time(end)
        if ended_at < started_at:
            raise ValueError(f"Workout ends before it starts: {title} at {start}.")
        workouts.append(
            HevyWorkout(
                title=title,
                started_at=started_at,
                ended_at=ended_at,
                description=workout_rows[0]["description"],
                blocks=blocks,
                payload_hash=hashlib.sha256(canonical.encode()).hexdigest(),
            )
        )

    return workouts


def _exercise_blocks(workout_rows: list[dict[str, str]]) -> tuple[ExerciseBlock, ...]:
    """Start a new block on an exercise change or a reset of the source set index."""

    blocks: list[ExerciseBlock] = []
    current: list[dict[str, str]] = []
    for row in workout_rows:
        reset = current and (
            row["exercise_title"] != current[-1]["exercise_title"]
            or number(row["set_index"]) <= number(current[-1]["set_index"])
        )
        if reset:
            blocks.append(block_from_rows(current))
            current = []
        current.append(row)
    if current:
        blocks.append(block_from_rows(current))
    return tuple(blocks)


def block_from_rows(rows: list[dict[str, str]]) -> ExerciseBlock:
    """Take shared metadata from the first row of one contiguous block."""

    first = rows[0]
    return ExerciseBlock(
        first["exercise_title"], first["exercise_notes"], first["superset_id"], tuple(rows)
    )


def parse_local_time(value: str) -> datetime:
    """Interpret export timestamps in the configured Hevy time zone."""

    return datetime.strptime(value, "%b %d, %Y, %I:%M %p").replace(tzinfo=TIMEZONE)


def number(value: str) -> float | None:
    """Preserve blank values and reject non-finite numeric fields."""

    if value == "":
        return None
    parsed = float(value)
    if not math.isfinite(parsed):
        raise ValueError(f"Non-finite number: {value}.")
    return int(parsed) if parsed.is_integer() else parsed


def validate_row(row: dict[str, str]) -> None:
    """Reject malformed values instead of silently changing imported history."""

    if row["set_type"].casefold() not in HEVY_SET_TYPES:
        raise ValueError(f"Unsupported Hevy set type: {row['set_type']}.")
    for field in ("set_index", "reps", "duration_seconds"):
        value = number(row[field])
        if value is not None and (not isinstance(value, int) or value < 0):
            raise ValueError(f"{field} must be a nonnegative integer.")
    for field in ("weight_lbs", "rpe"):
        value = number(row[field])
        if value is not None and value < 0:
            raise ValueError(f"{field} must be nonnegative.")
    rpe = number(row["rpe"])
    if rpe is not None and not 1 <= rpe <= 10:
        raise ValueError("rpe must be between 1 and 10.")


def infer_logging_mode(block: ExerciseBlock) -> str:
    """Infer a logging mode from the original exercise label and set fields."""

    if all(row["duration_seconds"] and not row["reps"] for row in block.rows):
        return "duration"
    if "(Weighted)" in block.title:
        return "weighted_bodyweight"
    if all(not row["weight_lbs"] for row in block.rows):
        return "bodyweight_reps"
    return "weight_reps"
