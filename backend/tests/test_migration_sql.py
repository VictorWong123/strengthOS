from pathlib import Path


MIGRATION_SQL = (
    Path(__file__).resolve().parents[2]
    / "supabase"
    / "migrations"
    / "202606180002_harden_workout_rls_constraints.sql"
).read_text(encoding="utf-8")

TRAINING_FEATURES_MIGRATION_SQL = (
    Path(__file__).resolve().parents[2]
    / "supabase"
    / "migrations"
    / "20260919233018_add_training_features.sql"
).read_text(encoding="utf-8")

WORKOUT_IMPORT_SQL = (
    Path(__file__).resolve().parents[2]
    / "supabase"
    / "migrations"
    / "20261212182354_add_workout_imports.sql"
).read_text(encoding="utf-8")

OAUTH_DATA_ACCESS_SQL = (
    Path(__file__).resolve().parents[2]
    / "supabase"
    / "migrations"
    / "20261212193734_restrict_delegated_oauth_data_access.sql"
).read_text(encoding="utf-8")

DEFERRED_EXERCISE_REFERENCE_SQL = (
    Path(__file__).resolve().parents[2]
    / "supabase"
    / "migrations"
    / "20261212194131_defer_exercise_reference_constraints.sql"
).read_text(encoding="utf-8")


def test_workout_sets_update_policy_checks_new_owner() -> None:
    policy_start = MIGRATION_SQL.index(
        'create policy "Users can update own sets" on public.workout_sets'
    )
    policy_sql = MIGRATION_SQL[policy_start:]

    assert "for update to authenticated using" in policy_sql
    assert ")) with check (exists (" in policy_sql
    assert policy_sql.count("where we.id = workout_exercise_id") == 2
    assert policy_sql.count("w.user_id = (select auth.uid())") == 2


def test_user_entered_workout_numbers_are_nonnegative() -> None:
    expected_constraints = [
        "add constraint workout_exercises_nonnegative_order check (exercise_order >= 0)",
        "add constraint workout_sets_nonnegative_order check (set_order >= 0)",
        "add constraint workout_sets_nonnegative_reps check (reps is null or reps >= 0)",
        "add constraint workout_sets_nonnegative_weight check (weight is null or weight >= 0)",
        "add constraint routine_exercises_nonnegative_order check (exercise_order >= 0)",
        "add constraint routine_exercises_nonnegative_target_sets check (target_sets is null or target_sets >= 0)",
    ]

    for constraint in expected_constraints:
        assert constraint in MIGRATION_SQL


def test_profile_names_are_added_without_breaking_existing_display_names() -> None:
    assert "add column if not exists first_name text" in TRAINING_FEATURES_MIGRATION_SQL
    assert "add column if not exists last_name text" in TRAINING_FEATURES_MIGRATION_SQL


def test_workout_import_is_atomic_idempotent_and_service_only() -> None:
    assert "pg_advisory_xact_lock" in WORKOUT_IMPORT_SQL
    assert "unique (user_id, source, external_id)" in WORKOUT_IMPORT_SQL
    assert "security invoker" in WORKOUT_IMPORT_SQL
    assert "from public, anon, authenticated" in WORKOUT_IMPORT_SQL
    assert "to service_role" in WORKOUT_IMPORT_SQL


def test_oauth_clients_cannot_grant_their_own_import_access() -> None:
    assert "auth.jwt() ->> 'client_id') is null" in WORKOUT_IMPORT_SQL
    assert "enable row level security" in WORKOUT_IMPORT_SQL


def test_delegated_oauth_tokens_are_restricted_from_direct_user_data_access() -> None:
    protected_tables = [
        "public.profiles",
        "public.exercises",
        "public.exercise_aliases",
        "public.workouts",
        "public.workout_exercises",
        "public.workout_sets",
        "public.routines",
        "public.routine_exercises",
        "public.exercise_cues",
        "public.body_measurements",
        "public.progress_photos",
        "public.workout_operations",
        "public.workout_import_identities",
        "public.exercise_import_identities",
        "public.workout_import_metadata",
        "public.mcp_import_permissions",
    ]

    for table in protected_tables:
        assert f"on {table} as restrictive for all to authenticated" in OAUTH_DATA_ACCESS_SQL
    assert OAUTH_DATA_ACCESS_SQL.count("(select auth.jwt()) ? 'client_id'") == 34
    assert "force row level security" not in OAUTH_DATA_ACCESS_SQL


def test_progress_photo_object_restriction_does_not_change_other_buckets() -> None:
    policy_start = OAUTH_DATA_ACCESS_SQL.index(
        'create policy "First-party sessions access progress photo objects"'
    )
    policy_sql = OAUTH_DATA_ACCESS_SQL[policy_start:]

    assert "on storage.objects as restrictive for all to authenticated" in policy_sql
    assert policy_sql.count("bucket_id <> 'progress-photos'") == 2
    assert "grant " not in policy_sql
    assert "revoke " not in policy_sql


def test_unsafe_inherited_table_privileges_are_revoked_without_removing_crud() -> None:
    revoke_start = OAUTH_DATA_ACCESS_SQL.index("revoke truncate, references, trigger on table")
    revoke_end = OAUTH_DATA_ACCESS_SQL.index("from anon, authenticated;", revoke_start)
    revoke_sql = OAUTH_DATA_ACCESS_SQL[revoke_start:revoke_end]

    assert "public.workouts" in revoke_sql
    assert "public.workout_sets" in revoke_sql
    assert "public.mcp_import_permissions" in revoke_sql
    assert "select" not in revoke_sql
    assert "insert" not in revoke_sql
    assert "update" not in revoke_sql
    assert "delete" not in revoke_sql
    assert "storage.objects" not in revoke_sql


def test_exercise_references_are_deferred_without_changing_delete_behavior() -> None:
    expected_constraints = [
        (
            "alter table public.workout_exercises\n"
            "    alter constraint workout_exercises_exercise_id_fkey\n"
            "    deferrable initially deferred;"
        ),
        (
            "alter table public.routine_exercises\n"
            "    alter constraint routine_exercises_exercise_id_fkey\n"
            "    deferrable initially deferred;"
        ),
    ]

    for constraint_sql in expected_constraints:
        assert constraint_sql in DEFERRED_EXERCISE_REFERENCE_SQL
    assert DEFERRED_EXERCISE_REFERENCE_SQL.count("alter constraint") == 2
    assert "cascade" not in DEFERRED_EXERCISE_REFERENCE_SQL
    assert "delete from" not in DEFERRED_EXERCISE_REFERENCE_SQL
    assert "update " not in DEFERRED_EXERCISE_REFERENCE_SQL
    assert "insert into" not in DEFERRED_EXERCISE_REFERENCE_SQL
