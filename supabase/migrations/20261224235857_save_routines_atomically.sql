-- Save the parent and its ordered exercises in one transaction. The caller's
-- existing RLS policies apply to every write, including exercise visibility.
create function public.save_routine(
  p_routine_id uuid,
  p_name text,
  p_notes text,
  p_exercises jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  saved_id uuid;
begin
  if owner_id is null or coalesce(auth.jwt() ? 'client_id', true) then
    raise exception 'First-party sign-in required' using errcode = '42501';
  end if;
  if nullif(btrim(p_name), '') is null then
    raise exception 'Enter a routine name' using errcode = '22023';
  end if;
  if jsonb_typeof(p_exercises) is distinct from 'array' or p_exercises = '[]'::jsonb then
    raise exception 'Add at least one exercise' using errcode = '22023';
  end if;

  if p_routine_id is null then
    insert into public.routines (user_id, name, notes)
    values (owner_id, btrim(p_name), p_notes)
    returning id into saved_id;
  else
    -- Updating the parent first serializes concurrent replacements of its rows.
    update public.routines
    set name = btrim(p_name), notes = p_notes, updated_at = now()
    where id = p_routine_id and user_id = owner_id
    returning id into saved_id;
    if not found then
      raise exception 'Routine unavailable' using errcode = '42501';
    end if;

    delete from public.routine_exercises where routine_id = saved_id;
  end if;

  -- The client supplies neither ownership nor ordering columns.
  insert into public.routine_exercises (
    routine_id, exercise_id, exercise_order, target_sets, target_reps, notes,
    target_rpe, rest_seconds, timer_enabled, superset_group
  )
  select saved_id, (item ->> 'exercise_id')::uuid, position - 1,
    (item ->> 'target_sets')::integer, item ->> 'target_reps', item ->> 'notes',
    (item ->> 'target_rpe')::numeric, (item ->> 'rest_seconds')::integer,
    coalesce((item ->> 'timer_enabled')::boolean, true), (item ->> 'superset_group')::uuid
  from jsonb_array_elements(p_exercises) with ordinality as exercises(item, position);

  return saved_id;
end;
$$;

revoke all on function public.save_routine(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_routine(uuid, text, text, jsonb) to authenticated;
