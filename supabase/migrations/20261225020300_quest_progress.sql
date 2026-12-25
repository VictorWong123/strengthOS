create function quest_private.ends_on(cadence text, starts date)
returns date language sql immutable strict set search_path = '' as $$
  select case when cadence = 'weekly' then starts + 7 else (starts + interval '1 month')::date end;
$$;

-- Aggregate by session before joining day-level history. A second session on
-- the same day never substitutes for a return visit.
create function quest_private.session_counts(b quest_private.boards, p_zone text, p_end date)
returns jsonb language sql stable set search_path = '' as $$
  with workouts as (
    select w.id, w.name, w.notes, w.started_at, w.completed_at,
      (w.completed_at at time zone p_zone)::date as day,
      coalesce(w.duration_seconds, greatest(0,extract(epoch from w.completed_at - w.started_at)
        - w.accumulated_pause_seconds)) as seconds
    from public.workouts w
    where w.user_id=b.user_id and w.completed_at <= now()
      and w.completed_at >= (b.period_start::timestamp at time zone p_zone)
      and w.completed_at < (p_end::timestamp at time zone p_zone)
  ), activity as (
    select w.id,w.day,e.exercise_id,r.id as routine_id,
      (r.created_at at time zone p_zone)::date >= b.period_start and r.created_at <= w.completed_at as created,
      nullif(lower(btrim(m.primary_muscle)),'') as muscle,s.reps
    from workouts w join public.workout_exercises e on e.workout_id=w.id
    join public.workout_sets s on s.workout_exercise_id=e.id and s.is_completed
    join public.exercises m on m.id=e.exercise_id
    left join public.routines r on r.id=e.source_routine_id and r.user_id=b.user_id
  ), visits as (
    select day, count(*) as sets, sum(reps) as reps, count(distinct exercise_id) as exercises
    from activity group by day
  ), routines as (
    select routine_id,count(distinct day) as days, bool_or(created) as fresh
    from activity where routine_id is not null group by routine_id
  ), reviews as (
    select r.workout_id,r.reviewed_at,(w.completed_at at time zone p_zone)::date as day
    from quest_private.reviews r join public.workouts w on w.id = r.workout_id and w.user_id = r.user_id
    where r.user_id=b.user_id and r.cadence=b.cadence and r.period_start=b.period_start
      and w.completed_at <= now()
  ), planned as (
    select w.day from workouts w join quest_private.plans p on p.user_id=b.user_id
      and p.day_planned=w.day and p.planned_at <= w.started_at
    where (w.started_at at time zone p_zone)::date = w.day
      and (b.cadence='monthly' or exists (
        select 1 from workouts earlier where earlier.day < w.day and earlier.completed_at <= p.planned_at
      ))
  )
  select jsonb_build_object(
    'days', count(distinct day),
    'target_days', count(distinct day),
    'weeks', count(distinct quest_private.period_start(day,'weekly')),
    'halves', least(2,count(distinct day) filter (where day < b.period_start + (p_end-b.period_start)/2))
             + least(2,count(distinct day) filter (where day >= b.period_start + (p_end-b.period_start)/2)),
    'fifteen', count(distinct day) filter (where seconds >= 900),
    'twenty', count(distinct day) filter (where seconds >= 1200),
    'minutes', floor(sum(seconds)/60), 'target_minutes', floor(sum(seconds)/60),
    'named', count(distinct day) filter (where name ~ '[^[:space:]]' and lower(btrim(name)) <> 'workout'),
    'notes', count(distinct day) filter (where notes ~ '[^[:space:]]'),
    'planned', (select count(distinct day) from planned),
    'reviewed', (select case when b.cadence='weekly' then count(distinct day) else count(*) end from reviews),
    'review_then_train', (select count(*) from reviews r join workouts w
      on r.day < w.day and r.reviewed_at <= w.started_at),
    'weekly_goals', (select count(*) from quest_private.awards a where a.user_id = b.user_id
      and a.cadence='weekly' and a.metric <> 'complete' and a.earned_on >= b.period_start and a.earned_on < p_end)
  ) || (select jsonb_build_object(
    'set_days',count(*) filter (where sets >= 5),'baseline',count(*) filter (where sets >= 3),
    'rep_days',count(*) filter (where reps >= 25),'exercise_days',count(*) filter (where exercises >= 3),
    'reps',sum(reps),'sets',sum(sets)
  ) from visits) || (select jsonb_build_object(
    'exercises', count(distinct exercise_id),'muscles',count(distinct muscle),
    'routine',count(distinct routine_id),
    'routine_days',count(distinct day) filter (where routine_id is not null),
    'different_routines',least(count(distinct routine_id),count(distinct day) filter (where routine_id is not null))
  ) from activity) || (select jsonb_build_object(
    'same_routine',max(days), 'new_routine',max(days) filter (where fresh)
  ) from routines)
  from workouts;
$$;

create function quest_private.counts(b quest_private.boards,p_zone text)
returns jsonb language sql stable set search_path = '' as $$
  select quest_private.session_counts(b,p_zone,ends) || quest_private.exercise_counts(b,p_zone,ends)
  from quest_private.ends_on(b.cadence,b.period_start) ends;
$$;

revoke all on function quest_private.ends_on(text,date),
  quest_private.session_counts(quest_private.boards,text,date),
  quest_private.counts(quest_private.boards,text) from public, anon, authenticated;
