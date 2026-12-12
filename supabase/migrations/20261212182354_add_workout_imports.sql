-- Idempotent, user-scoped workout imports for trusted MCP clients.

create table public.workout_import_identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workout_id uuid not null references public.workouts(id) on delete cascade,
  source text not null,
  external_id text not null,
  fingerprint text not null,
  created_at timestamptz not null default now(),
  constraint workout_import_identities_source_nonempty check (length(trim(source)) > 0),
  constraint workout_import_identities_external_id_nonempty check (length(trim(external_id)) > 0),
  unique (user_id, source, external_id)
);
create index workout_import_identities_fingerprint_idx
  on public.workout_import_identities(user_id, fingerprint);
create index workout_import_identities_workout_idx
  on public.workout_import_identities(workout_id);

create table public.exercise_import_identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  source text not null,
  external_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, source, external_id)
);
create index exercise_import_identities_exercise_idx
  on public.exercise_import_identities(exercise_id);

create table public.workout_import_metadata (
  workout_id uuid primary key references public.workouts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint workout_import_metadata_object check (jsonb_typeof(metadata) = 'object')
);
create index workout_import_metadata_user_idx
  on public.workout_import_metadata(user_id, created_at desc);

create table public.mcp_import_permissions (
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null,
  client_name text not null,
  can_import boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, client_id),
  constraint mcp_import_permissions_client_name_nonempty check (length(trim(client_name)) > 0)
);

alter table public.workout_import_identities enable row level security;
alter table public.exercise_import_identities enable row level security;
alter table public.workout_import_metadata enable row level security;
alter table public.mcp_import_permissions enable row level security;
create policy "Users read own workout import identities"
  on public.workout_import_identities for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users read own exercise import identities"
  on public.exercise_import_identities for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users read own workout import metadata"
  on public.workout_import_metadata for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users manage own MCP import permissions"
  on public.mcp_import_permissions for all to authenticated
  using ((select auth.uid()) = user_id and (select auth.jwt() ->> 'client_id') is null)
  with check ((select auth.uid()) = user_id and (select auth.jwt() ->> 'client_id') is null);

revoke all on public.workout_import_identities from anon, authenticated;
revoke all on public.exercise_import_identities from anon, authenticated;
revoke all on public.workout_import_metadata from anon, authenticated;
revoke all on public.mcp_import_permissions from anon, authenticated;
grant select on public.workout_import_identities to authenticated;
grant select on public.exercise_import_identities to authenticated;
grant select on public.workout_import_metadata to authenticated;
grant select, insert, update, delete on public.mcp_import_permissions to authenticated;
grant all on public.workout_import_identities to service_role;
grant all on public.exercise_import_identities to service_role;
grant all on public.workout_import_metadata to service_role;
grant all on public.mcp_import_permissions to service_role;

create or replace function public.workout_content_matches(
  p_workout_id uuid,
  p_exercises jsonb
) returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select
    (select count(*) from public.workout_exercises we where we.workout_id = p_workout_id)
      = jsonb_array_length(p_exercises)
    and not exists (
      select 1
      from jsonb_array_elements(p_exercises) with ordinality incoming(exercise, position)
      where not exists (
        select 1
        from public.workout_exercises we
        join public.exercises e on e.id = we.exercise_id
        where we.workout_id = p_workout_id
          and we.exercise_order = incoming.position::integer - 1
          and e.normalized_name = incoming.exercise ->> 'normalized_name'
          and (select count(*) from public.workout_sets ws where ws.workout_exercise_id = we.id)
            = jsonb_array_length(incoming.exercise -> 'sets')
          and not exists (
            select 1
            from jsonb_array_elements(incoming.exercise -> 'sets') with ordinality incoming_set(item, set_position)
            left join public.workout_sets ws
              on ws.workout_exercise_id = we.id
             and ws.set_order = incoming_set.set_position::integer - 1
            where ws.id is null
               or ws.set_type is distinct from incoming_set.item ->> 'set_type'
               or ws.weight is distinct from (incoming_set.item ->> 'weight')::numeric
               or ws.reps is distinct from (incoming_set.item ->> 'reps')::integer
               or ws.duration_seconds is distinct from (incoming_set.item ->> 'duration_seconds')::integer
               or ws.assistance_weight is distinct from (incoming_set.item ->> 'assistance_weight')::numeric
               or ws.bodyweight is distinct from (incoming_set.item ->> 'bodyweight')::numeric
               or ws.rpe is distinct from (incoming_set.item ->> 'rpe')::numeric
          )
      )
    );
$$;

revoke all on function public.workout_content_matches(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.workout_content_matches(uuid, jsonb) to service_role;

create or replace function public.import_workout(
  p_user_id uuid,
  p_source text,
  p_external_id text,
  p_fingerprint text,
  p_workout jsonb,
  p_time_tolerance_seconds integer,
  p_dry_run boolean,
  p_max_payload_bytes integer
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  candidate_ids uuid[];
  candidate_count integer;
  result_reason text;
  new_workout_id uuid;
  new_exercise_id uuid;
  new_workout_exercise_id uuid;
  exercise_item jsonb;
  set_item jsonb;
  exercise_index integer;
  set_index integer;
  visible_match_count integer;
  imported_exercises integer := 0;
  imported_sets integer := 0;
  v_started_at timestamptz := (p_workout ->> 'started_at')::timestamptz;
  v_completed_at timestamptz := (p_workout ->> 'completed_at')::timestamptz;
  v_candidate_started_at timestamptz;
  v_candidate_completed_at timestamptz;
  v_candidate_import_hash text;
begin
  if p_user_id is null or p_source is null or trim(p_source) = ''
     or p_external_id is null or trim(p_external_id) = ''
     or p_fingerprint is null or length(p_fingerprint) <> 64 then
    raise exception 'Invalid workout import identity';
  end if;
  if p_time_tolerance_seconds < 0 then
    raise exception 'Invalid workout matching tolerance';
  end if;
  if p_max_payload_bytes < 1 or pg_column_size(p_workout) > p_max_payload_bytes then
    raise exception 'Workout import payload is too large';
  end if;
  if v_started_at is null or v_completed_at is null or v_completed_at <= v_started_at then
    raise exception 'Invalid completed workout interval';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select array_agg(i.workout_id order by i.created_at), count(*)
    into candidate_ids, candidate_count
  from public.workout_import_identities i
  where i.user_id = p_user_id and i.source = p_source and i.external_id = p_external_id;
  if candidate_count > 0 then
    return jsonb_build_object(
      'status', 'skipped', 'reason', 'duplicate_external_id',
      'workout_id', candidate_ids[1], 'matching_workout_ids', to_jsonb(candidate_ids)
    );
  end if;

  -- Workouts created by older importers predate the identity mapping table.
  select array_agg(w.id order by w.created_at), count(*)
    into candidate_ids, candidate_count
  from public.workouts w
  where w.user_id = p_user_id and w.source = p_source and w.external_id = p_external_id;
  if candidate_count > 0 then
    if not p_dry_run then
      insert into public.workout_import_identities
        (user_id, workout_id, source, external_id, fingerprint)
      values (p_user_id, candidate_ids[1], p_source, p_external_id, p_fingerprint)
      on conflict (user_id, source, external_id) do nothing;
    end if;
    return jsonb_build_object(
      'status', 'skipped', 'reason', 'duplicate_external_id',
      'workout_id', candidate_ids[1], 'matching_workout_ids', to_jsonb(candidate_ids)
    );
  end if;

  if p_source = 'hevy' and p_workout -> 'metadata' ->> 'legacy_external_id' is not null then
    select array_agg(w.id order by w.created_at), count(*)
      into candidate_ids, candidate_count
    from public.workouts w
    where w.user_id = p_user_id and w.source = 'hevy'
      and w.external_id = p_workout -> 'metadata' ->> 'legacy_external_id';
    if candidate_count > 0 then
      if not p_dry_run then
        insert into public.workout_import_identities
          (user_id, workout_id, source, external_id, fingerprint)
        values (p_user_id, candidate_ids[1], p_source, p_external_id, p_fingerprint)
        on conflict (user_id, source, external_id) do nothing;
      end if;
      return jsonb_build_object(
        'status', 'skipped', 'reason', 'duplicate_external_id',
        'workout_id', candidate_ids[1], 'matching_workout_ids', to_jsonb(candidate_ids)
      );
    end if;
  end if;

  select array_agg(w.id order by w.created_at), count(*)
    into candidate_ids, candidate_count
  from public.workouts w
  where w.user_id = p_user_id and (
    (w.completed_at is not null and w.started_at < v_completed_at and v_started_at < w.completed_at)
    or (w.completed_at is null
      and abs(extract(epoch from (w.started_at - v_started_at))) <= p_time_tolerance_seconds)
  );
  if candidate_count > 1 then
    return jsonb_build_object(
      'status', 'conflict', 'reason', 'multiple_matches',
      'workout_id', candidate_ids[1], 'matching_workout_ids', to_jsonb(candidate_ids)
    );
  end if;
  if candidate_count = 1 then
    select w.started_at, w.completed_at, w.import_hash
      into v_candidate_started_at, v_candidate_completed_at, v_candidate_import_hash
    from public.workouts w where w.id = candidate_ids[1];
    if v_candidate_completed_at is null then
      return jsonb_build_object(
        'status', 'conflict', 'reason', 'overlapping_workout',
        'workout_id', candidate_ids[1], 'matching_workout_ids', to_jsonb(candidate_ids)
      );
    end if;
    if abs(extract(epoch from (v_candidate_started_at - v_started_at))) <= p_time_tolerance_seconds
       and abs(extract(epoch from (v_candidate_completed_at - v_completed_at))) <= p_time_tolerance_seconds then
      result_reason := 'duplicate_time';
    elsif v_candidate_import_hash = p_fingerprint
       or public.workout_content_matches(candidate_ids[1], p_workout -> 'exercises') then
      result_reason := 'duplicate_fingerprint';
    else
      return jsonb_build_object(
        'status', 'conflict', 'reason', 'overlapping_workout',
        'workout_id', candidate_ids[1], 'matching_workout_ids', to_jsonb(candidate_ids)
      );
    end if;
    if not p_dry_run then
      insert into public.workout_import_identities
        (user_id, workout_id, source, external_id, fingerprint)
      values (p_user_id, candidate_ids[1], p_source, p_external_id, p_fingerprint)
      on conflict (user_id, source, external_id) do nothing;
    end if;
    return jsonb_build_object(
      'status', 'skipped', 'reason', result_reason,
      'workout_id', candidate_ids[1], 'matching_workout_ids', to_jsonb(candidate_ids)
    );
  end if;

  if p_dry_run then
    return jsonb_build_object(
      'status', 'would_import', 'reason', 'dry_run',
      'matching_workout_ids', '[]'::jsonb,
      'exercises_imported', jsonb_array_length(p_workout -> 'exercises'),
      'sets_imported', (
        select coalesce(sum(jsonb_array_length(value -> 'sets')), 0)
        from jsonb_array_elements(p_workout -> 'exercises')
      )
    );
  end if;

  insert into public.workouts
    (user_id, name, started_at, completed_at, duration_seconds, notes, source, external_id, import_hash)
  values (
    p_user_id, p_workout ->> 'name', v_started_at, v_completed_at,
    (p_workout ->> 'duration_seconds')::integer, p_workout ->> 'notes',
    p_source, p_external_id, p_fingerprint
  ) returning id into new_workout_id;
  insert into public.workout_import_identities
    (user_id, workout_id, source, external_id, fingerprint)
  values (p_user_id, new_workout_id, p_source, p_external_id, p_fingerprint);
  if p_workout -> 'metadata' ->> 'legacy_external_id' is not null then
    insert into public.workout_import_identities
      (user_id, workout_id, source, external_id, fingerprint)
    values (
      p_user_id, new_workout_id, p_source,
      p_workout -> 'metadata' ->> 'legacy_external_id', p_fingerprint
    ) on conflict (user_id, source, external_id) do nothing;
  end if;

  for exercise_item, exercise_index in
    select value, ordinality::integer - 1
    from jsonb_array_elements(p_workout -> 'exercises') with ordinality
  loop
    new_exercise_id := null;
    if exercise_item ->> 'external_id' is not null then
      select e.id into new_exercise_id
      from public.exercise_import_identities i
      join public.exercises e on e.id = i.exercise_id
      where i.user_id = p_user_id and i.source = p_source
        and i.external_id = exercise_item ->> 'external_id'
        and (e.user_id is null or e.user_id = p_user_id);
    end if;
    if new_exercise_id is null and exercise_item ->> 'mapped_source' is not null then
      select e.id into new_exercise_id
      from public.exercises e
      where e.source = exercise_item ->> 'mapped_source'
        and e.external_id = exercise_item ->> 'mapped_external_id'
        and (e.user_id is null or e.user_id = p_user_id);
    end if;
    if new_exercise_id is null then
      select count(*), (array_agg(e.id order by e.id))[1]
        into visible_match_count, new_exercise_id
      from public.exercises e
      where e.normalized_name = exercise_item ->> 'normalized_name'
        and e.is_active = true and (e.user_id is null or e.user_id = p_user_id);
      if visible_match_count <> 1 then new_exercise_id := null; end if;
    end if;
    if new_exercise_id is null then
      insert into public.exercises
        (external_id, source, user_id, name, normalized_name, is_custom, is_active, logging_mode)
      values (
        'import-' || md5(p_user_id::text || ':' || (exercise_item ->> 'normalized_name')),
        'custom', p_user_id, exercise_item ->> 'name', exercise_item ->> 'normalized_name',
        true, true, exercise_item ->> 'logging_mode'
      )
      on conflict (source, external_id) do nothing
      returning id into new_exercise_id;
      if new_exercise_id is null then
        select e.id into new_exercise_id
        from public.exercises e
        where e.source = 'custom'
          and e.external_id = 'import-' || md5(p_user_id::text || ':' || (exercise_item ->> 'normalized_name'))
          and e.user_id = p_user_id;
      end if;
      if new_exercise_id is null then
        raise exception 'Unable to resolve private imported exercise';
      end if;
    end if;
    if exercise_item ->> 'external_id' is not null then
      insert into public.exercise_import_identities(user_id, exercise_id, source, external_id)
      values (p_user_id, new_exercise_id, p_source, exercise_item ->> 'external_id')
      on conflict (user_id, source, external_id) do nothing;
    end if;
    insert into public.workout_exercises
      (workout_id, exercise_id, exercise_order, logging_mode, session_notes, superset_group, source_name)
    values (
      new_workout_id, new_exercise_id, exercise_index,
      exercise_item ->> 'logging_mode', exercise_item ->> 'notes',
      (exercise_item ->> 'superset_group')::uuid, exercise_item ->> 'name'
    ) returning id into new_workout_exercise_id;
    imported_exercises := imported_exercises + 1;

    for set_item, set_index in
      select value, ordinality::integer - 1
      from jsonb_array_elements(exercise_item -> 'sets') with ordinality
    loop
      insert into public.workout_sets
        (workout_exercise_id, set_order, set_type, weight, reps, duration_seconds,
         assistance_weight, bodyweight, rpe, notes, is_completed)
      values (
        new_workout_exercise_id, set_index, set_item ->> 'set_type',
        (set_item ->> 'weight')::numeric, (set_item ->> 'reps')::integer,
        (set_item ->> 'duration_seconds')::integer,
        (set_item ->> 'assistance_weight')::numeric, (set_item ->> 'bodyweight')::numeric,
        (set_item ->> 'rpe')::numeric, set_item ->> 'notes', true
      );
      imported_sets := imported_sets + 1;
    end loop;
  end loop;

  insert into public.workout_import_metadata(workout_id, user_id, source, metadata)
  values (
    new_workout_id, p_user_id, p_source,
    jsonb_build_object('workout', coalesce(p_workout -> 'metadata', '{}'::jsonb), 'exercises', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'metadata', coalesce(exercise -> 'metadata', '{}'::jsonb),
        'sets', (select coalesce(jsonb_agg(coalesce(item -> 'metadata', '{}'::jsonb)), '[]'::jsonb)
                 from jsonb_array_elements(exercise -> 'sets') item)
      ) order by ordinality), '[]'::jsonb)
      from jsonb_array_elements(p_workout -> 'exercises') with ordinality imported(exercise, ordinality)
    ))
  );
  return jsonb_build_object(
    'status', 'imported', 'reason', 'imported', 'workout_id', new_workout_id,
    'matching_workout_ids', '[]'::jsonb,
    'exercises_imported', imported_exercises, 'sets_imported', imported_sets
  );
end;
$$;

revoke all on function public.import_workout(uuid, text, text, text, jsonb, integer, boolean, integer)
  from public, anon, authenticated;
grant execute on function public.import_workout(uuid, text, text, text, jsonb, integer, boolean, integer)
  to service_role;
