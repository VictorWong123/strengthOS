"""Validate a Hevy CSV and emit one idempotent SQL transaction for review.

The command is dry-run only unless ``--emit-sql`` is provided. It never opens
a database connection, so account resolution and execution remain separate,
explicit steps.
"""

from __future__ import annotations

import argparse
import json
import uuid
from pathlib import Path

from app.imports.adapters.hevy_csv import (
    TIMEZONE,
    ExerciseBlock,
    HevyWorkout,
    block_from_rows,
    infer_logging_mode,
    number,
    parse_hevy_csv,
    parse_local_time,
    validate_row,
)
from app.imports.exercise_mappings import MAPPED_EXERCISES
from app.imports.hevy_sql import (
    emit_sql,
    exercise_sql,
    safe_dollar_delimiter,
    sql,
    sql_or_null,
    stable_id,
)

# Keep the original script's public import paths available to existing callers.
__all__ = [
    "TIMEZONE",
    "ExerciseBlock",
    "HevyWorkout",
    "block_from_rows",
    "emit_sql",
    "exercise_sql",
    "infer_logging_mode",
    "main",
    "number",
    "parse_hevy_csv",
    "parse_local_time",
    "safe_dollar_delimiter",
    "sql",
    "sql_or_null",
    "stable_id",
    "validate_row",
]


def main() -> None:
    """Print a dry-run summary, writing SQL only when requested."""

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--user-id", type=uuid.UUID, required=True)
    parser.add_argument("--emit-sql", type=Path)
    args = parser.parse_args()
    workouts = parse_hevy_csv(args.csv)
    summary = {
        "workouts": len(workouts),
        "exercise_blocks": sum(len(item.blocks) for item in workouts),
        "sets": sum(len(block.rows) for item in workouts for block in item.blocks),
        "mapped_titles": len(MAPPED_EXERCISES),
        "private_titles": len(
            {block.title for item in workouts for block in item.blocks} - MAPPED_EXERCISES.keys()
        ),
    }
    if args.emit_sql:
        args.emit_sql.write_text(emit_sql(workouts, args.user_id), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
