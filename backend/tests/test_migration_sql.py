from pathlib import Path

MIGRATIONS_DIR = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
FIRST_PARTY = "coalesce((select auth.jwt()) ? 'client_id', true) = false"


def read_migration(filename: str) -> str:
    return (MIGRATIONS_DIR / filename).read_text(encoding="utf-8")


def compact_sql(sql: str) -> str:
    statements = " ".join(line.partition("--")[0] for line in sql.splitlines())
    return " ".join(statements.split())


MIGRATION_SQL = read_migration("202606180002_harden_workout_rls_constraints.sql")
TRAINING_FEATURES_MIGRATION_SQL = read_migration("20260919233018_add_training_features.sql")
WORKOUT_IMPORT_SQL = read_migration("20261212182354_add_workout_imports.sql")
OAUTH_DATA_ACCESS_SQL = read_migration(
    "20261212193734_restrict_delegated_oauth_data_access.sql"
)
DEFERRED_EXERCISE_REFERENCE_SQL = read_migration(
    "20261212194131_defer_exercise_reference_constraints.sql"
)
QUEST_SQL = compact_sql(read_migration("20261224204252_workout_quests_and_wardrobe.sql"))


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


def test_training_migration_leaves_display_name_untouched() -> None:
    sql = compact_sql(TRAINING_FEATURES_MIGRATION_SQL)
    profiles = sql.split("alter table public.profiles ")[1].split(";")[0]
    assert "add column if not exists first_name text" in profiles
    assert "add column if not exists last_name text" in profiles
    assert "display_name" not in sql


def test_import_rpc_locks_per_user_and_limits_execution_to_service_role() -> None:
    sql = compact_sql(WORKOUT_IMPORT_SQL)
    identities = sql.split("create table public.workout_import_identities (")[1].split(";")[0]
    assert "unique (user_id, source, external_id)" in identities
    function = sql.split("create or replace function public.import_workout(")[1].split("$$;")[0]
    assert "security invoker" in function
    assert "pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0))" in function
    rpc = "public.import_workout(uuid, text, text, text, jsonb, integer, boolean, integer)"
    assert f"revoke all on function {rpc} from public, anon, authenticated;" in sql
    assert f"grant execute on function {rpc} to service_role;" in sql


def test_import_permissions_require_a_first_party_owner() -> None:
    sql = compact_sql(WORKOUT_IMPORT_SQL)
    assert "alter table public.mcp_import_permissions enable row level security;" in sql
    owner = "(select auth.uid()) = user_id and (select auth.jwt() ->> 'client_id') is null"
    scope = "on public.mcp_import_permissions for all to authenticated"
    assert f"{scope} using ({owner}) with check ({owner});" in sql


def test_first_party_policy_guards_reads_and_writes_on_each_table() -> None:
    protected_tables = [
        "profiles",
        "body_measurements",
        "progress_photos",
        "exercises",
        "exercise_aliases",
        "exercise_cues",
        "routines",
        "routine_exercises",
        "workouts",
        "workout_exercises",
        "workout_sets",
        "workout_operations",
        "workout_import_identities",
        "exercise_import_identities",
        "workout_import_metadata",
        "mcp_import_permissions",
    ]
    sql = compact_sql(OAUTH_DATA_ACCESS_SQL)
    for table in protected_tables:
        scope = f"on public.{table} as restrictive for all to authenticated"
        assert f"{scope} using ({FIRST_PARTY}) with check ({FIRST_PARTY});" in sql
    assert "force row level security" not in sql


def test_progress_photo_object_restriction_does_not_change_other_buckets() -> None:
    policy_start = OAUTH_DATA_ACCESS_SQL.index(
        'create policy "First-party sessions access progress photo objects"'
    )
    policy_sql = compact_sql(OAUTH_DATA_ACCESS_SQL[policy_start:])
    scope = "on storage.objects as restrictive for all to authenticated"
    guard = f"bucket_id <> 'progress-photos' or {FIRST_PARTY}"
    assert f"{scope} using ( {guard} ) with check ( {guard} );" in policy_sql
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


def test_quest_data_is_private_to_first_party_accounts() -> None:
    assert "add column gender text check (gender in ('male', 'female'))" in QUEST_SQL
    for table in ("goals", "awards", "wardrobes"):
        assert f"alter table quest_private.{table} enable row level security;" in QUEST_SQL
    revoke = "revoke all on all tables in schema quest_private from public, anon, authenticated;"
    assert revoke in QUEST_SQL
    for schema in ("public", "quest_private"):
        rpc = f"{schema}.sync_workout_quests(text, text)"
        assert f"revoke all on function {rpc} from public, anon, authenticated;" in QUEST_SQL
        assert f"grant execute on function {rpc} to authenticated;" in QUEST_SQL
    assert "security invoker set search_path = ''" in QUEST_SQL
    assert "security definer set search_path = ''" in QUEST_SQL
    assert "owner_id uuid := auth.uid()" in QUEST_SQL
    assert "if owner_id is null or coalesce(auth.jwt() ? 'client_id', true)" in QUEST_SQL
    assert QUEST_SQL.count("references auth.users(id) on delete cascade") == 2


def test_quest_credits_and_spending_are_serialized_and_idempotent() -> None:
    assert "primary key (user_id, cadence, period_start, target)" in QUEST_SQL
    assert "on public.workouts (user_id, completed_at) where completed_at is not null" in QUEST_SQL
    assert "from public.workouts where user_id = owner_id" in QUEST_SQL
    assert "and completed_at <= now()" in QUEST_SQL
    lock = QUEST_SQL.index("from quest_private.wardrobes where user_id = owner_id for update")
    credit = QUEST_SQL.index(
        "on conflict (user_id, cadence, period_start, target) do nothing returning points"
    )
    owned = QUEST_SQL.index("if not (p_item = any(wardrobe.owned))")
    debit = QUEST_SQL.index("wardrobe.balance := wardrobe.balance - price")
    assert lock < credit < owned < debit
    assert "check (balance >= 0)" in QUEST_SQL
    assert "check (top = any(owned))" in QUEST_SQL
    assert "check (bottom = any(owned))" in QUEST_SQL
