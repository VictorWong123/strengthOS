"""Render validated Hevy workouts as reviewable SQL without opening a connection."""

from __future__ import annotations

import hashlib
import json
import uuid
from collections.abc import Iterator

from app.imports.adapters.hevy_csv import ExerciseBlock, HevyWorkout, infer_logging_mode, number
from app.imports.constants import DUPLICATE_TIME_TOLERANCE_SECONDS, HEVY_SET_TYPES
from app.imports.exercise_mappings import MAPPED_EXERCISES, PRIMARY_MUSCLES


def emit_sql(workouts: list[HevyWorkout], user_id: uuid.UUID) -> str:
    """Build an all-or-nothing, conflict-detecting import transaction."""

    lines = [
        "begin;",
        "set local standard_conforming_strings = on;",
        "set local statement_timeout = '60s';",
        f"select pg_advisory_xact_lock(hashtextextended({sql(str(user_id))}, 0));",
    ]
    lines.extend(_private_exercise_statements(workouts, user_id))
    for workout in workouts:
        lines.extend(_workout_statements(workout, user_id))
    lines.extend(["commit;", ""])
    return "\n".join(lines)


def _private_exercise_statements(workouts: list[HevyWorkout], user_id: uuid.UUID) -> Iterator[str]:
    private_blocks: dict[str, ExerciseBlock] = {}
    for workout in workouts:
        for block in workout.blocks:
            if block.title not in MAPPED_EXERCISES:
                private_blocks.setdefault(block.title, block)
    for title in sorted(private_blocks):
        exercise_id = stable_id(user_id, f"exercise:{title}")
        mode = infer_logging_mode(private_blocks[title])
        external_id = f"hevy-{hashlib.sha256(f'{user_id}:{title}'.encode()).hexdigest()[:24]}"
        yield (
            "insert into public.exercises "
            "(id, external_id, source, user_id, name, normalized_name, primary_muscle, is_custom, is_active, logging_mode) select "
            f"{sql(exercise_id)}::uuid, {sql(external_id)}, 'custom', {sql(user_id)}::uuid, {sql(title)}, {sql(title.casefold())}, {sql_or_null(PRIMARY_MUSCLES.get(title))}, true, true, {sql(mode)} "
            "where not exists (select 1 from public.exercises where "
            f"user_id = {sql(user_id)}::uuid and normalized_name = {sql(title.casefold())}) "
            "on conflict (source, external_id) do nothing;"
        )


def _workout_statements(workout: HevyWorkout, user_id: uuid.UUID) -> Iterator[str]:
    delimiter = safe_dollar_delimiter(workout)
    external_id = hashlib.sha256(
        f"{workout.started_at.isoformat()}:{workout.title}".encode()
    ).hexdigest()[:32]
    workout_id = stable_id(user_id, f"workout:{external_id}")
    yield (
        "do $$ begin if exists (select 1 from public.workouts where "
        f"user_id = {sql(user_id)} and source = 'hevy' and external_id = {sql(external_id)} "
        f"and import_hash is distinct from {sql(workout.payload_hash)}) then "
        "raise exception 'Hevy import conflict; source row changed'; end if; end $$;"
    )
    yield (
        f"do {delimiter} begin if not exists (select 1 from public.workouts where "
        f"user_id = {sql(user_id)} and source = 'hevy' and external_id = {sql(external_id)}) "
        "and not exists (select 1 from public.workouts where "
        f"user_id = {sql(user_id)} and completed_at is not null "
        f"and started_at < {sql(workout.ended_at.isoformat())}::timestamptz "
        f"and {sql(workout.started_at.isoformat())}::timestamptz < completed_at "
        f"and abs(extract(epoch from (started_at - {sql(workout.started_at.isoformat())}::timestamptz))) <= {DUPLICATE_TIME_TOLERANCE_SECONDS} "
        f"and abs(extract(epoch from (completed_at - {sql(workout.ended_at.isoformat())}::timestamptz))) <= {DUPLICATE_TIME_TOLERANCE_SECONDS}) then"
    )
    duration = max(0, int((workout.ended_at - workout.started_at).total_seconds()))
    yield (
        "insert into public.workouts "
        "(id, user_id, name, started_at, completed_at, duration_seconds, notes, source, external_id, import_hash) values "
        f"({sql(workout_id)}, {sql(user_id)}, {sql(workout.title)}, {sql(workout.started_at.isoformat())}, "
        f"{sql(workout.ended_at.isoformat())}, {duration}, {sql_or_null(workout.description)}, 'hevy', {sql(external_id)}, {sql(workout.payload_hash)}) "
        "on conflict (user_id, source, external_id) where external_id is not null do nothing;"
    )
    yield from _block_statements(workout.blocks, user_id, workout_id, external_id)
    yield f"end if; end {delimiter};"


def _block_statements(
    blocks: tuple[ExerciseBlock, ...],
    user_id: uuid.UUID,
    workout_id: uuid.UUID,
    external_id: str,
) -> Iterator[str]:
    for exercise_order, block in enumerate(blocks):
        workout_exercise_id = stable_id(user_id, f"workout-exercise:{external_id}:{exercise_order}")
        exercise_id = exercise_sql(user_id, block.title)
        superset = (
            stable_id(user_id, f"superset:{external_id}:{block.superset_id}")
            if block.superset_id
            else None
        )
        mode = infer_logging_mode(block)
        yield (
            "insert into public.workout_exercises "
            "(id, workout_id, exercise_id, exercise_order, logging_mode, session_notes, superset_group, source_name) values "
            f"({sql(workout_exercise_id)}, {sql(workout_id)}, {exercise_id}, {exercise_order}, {sql(mode)}, "
            f"{sql_or_null(block.notes)}, {sql_or_null(superset)}, {sql(block.title)}) on conflict (id) do nothing;"
        )
        for row_order, row in enumerate(block.rows):
            set_id = stable_id(user_id, f"set:{external_id}:{exercise_order}:{row_order}")
            yield (
                "insert into public.workout_sets "
                "(id, workout_exercise_id, set_order, set_type, weight, reps, duration_seconds, rpe, is_completed, completed_at) values "
                f"({sql(set_id)}, {sql(workout_exercise_id)}, {int(number(row['set_index']) or 0)}, {sql(HEVY_SET_TYPES[row['set_type'].casefold()].value)}, "
                f"{sql_or_null(number(row['weight_lbs']))}, {sql_or_null(number(row['reps']))}, "
                f"{sql_or_null(number(row['duration_seconds']))}, {sql_or_null(number(row['rpe']))}, true, null) "
                "on conflict (id) do nothing;"
            )


def exercise_sql(user_id: uuid.UUID, title: str) -> str:
    """Resolve a catalog or user-owned exercise in the generated transaction."""

    if title in MAPPED_EXERCISES:
        source, external_id = MAPPED_EXERCISES[title]
        return f"(select id from public.exercises where source = {sql(source)} and external_id = {sql(external_id)})"
    stable_exercise_id = stable_id(user_id, f"exercise:{title}")
    return (
        "(select id from public.exercises where user_id = "
        f"{sql(user_id)} and normalized_name = {sql(title.casefold())} "
        f"order by case when id = {sql(stable_exercise_id)}::uuid then 0 else 1 end limit 1)"
    )


def stable_id(user_id: uuid.UUID, label: str) -> uuid.UUID:
    """Build a deterministic import identifier scoped to one account."""

    return uuid.uuid5(user_id, f"strengthos:hevy:{label}")


def safe_dollar_delimiter(workout: HevyWorkout) -> str:
    """Choose a PL/pgSQL delimiter absent from all source-controlled text."""

    source = json.dumps(
        [
            workout.title,
            workout.description,
            [row for block in workout.blocks for row in block.rows],
        ],
        sort_keys=True,
    )
    suffix = 0
    while True:
        delimiter = f"$hevy_{workout.payload_hash[:16]}_{suffix}$"
        if delimiter not in source:
            return delimiter
        suffix += 1


def sql(value: object) -> str:
    """Quote a source value for the transaction with standard-conforming strings."""

    text = str(value)
    if "\x00" in text:
        raise ValueError("PostgreSQL text values cannot contain NUL bytes.")
    return "'" + text.replace("'", "''") + "'"


def sql_or_null(value: object | None) -> str:
    """Render an optional field, treating an empty string as SQL null."""

    return "null" if value is None or value == "" else sql(value)
