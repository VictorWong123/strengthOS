-- A per-account high-water mark keeps ordinary refreshes bounded.
alter table quest_private.wardrobes add column reconciled_on date;

-- Keep past awards and balances. Several quests can now share a numeric target.
alter table quest_private.awards add column metric text;
update quest_private.awards set metric = 'legacy_' || target;
alter table quest_private.awards
  alter column metric set not null,
  drop constraint awards_pkey,
  add primary key (user_id, cadence, period_start, metric);

alter table quest_private.goals
  add column family text,
  add column metric text;
update quest_private.goals set family = 'legacy', metric = 'legacy_' || target;
alter table quest_private.goals
  alter column family set not null,
  alter column metric set not null,
  drop constraint goals_pkey,
  add primary key (cadence, metric);

-- Draw one goal per family. Any single short workout can meet the weekly goals.
-- The corresponding monthly targets allow for rest weeks.
insert into quest_private.goals (cadence, family, metric, target, points) values
  ('weekly',  'attendance', 'workouts', 1, 20),
  ('weekly',  'training', 'sets', 2, 10),
  ('weekly',  'training', 'reps', 8, 10),
  ('weekly',  'training', 'exercises', 2, 10),
  ('weekly',  'logging', 'named', 1, 10),
  ('weekly',  'logging', 'notes', 1, 10),
  ('weekly',  'logging', 'reviewed', 1, 10),
  ('monthly', 'attendance', 'days', 3, 50),
  ('monthly', 'attendance', 'weeks', 2, 50),
  ('monthly', 'time', 'minutes', 30, 30),
  ('monthly', 'time', 'ten_minutes', 2, 30),
  ('monthly', 'practice', 'repeated', 2, 30),
  ('monthly', 'training', 'sets', 6, 30),
  ('monthly', 'training', 'reps', 24, 30),
  ('monthly', 'training', 'exercises', 3, 30),
  ('monthly', 'logging', 'named', 2, 30),
  ('monthly', 'logging', 'notes', 2, 30),
  ('monthly', 'logging', 'reviewed', 2, 30);

-- Only record a review while a review quest is open. The same workout can
-- count once per draw. It can be from a previous period, including on rest days.
create table quest_private.reviews (
  user_id uuid not null references auth.users(id) on delete cascade,
  cadence text not null check (cadence in ('weekly', 'monthly')),
  period_start date not null,
  workout_id uuid not null references public.workouts(id) on delete cascade,
  primary key (user_id, cadence, period_start, workout_id)
);
create index quest_reviews_workout_idx on quest_private.reviews (workout_id);
alter table quest_private.reviews enable row level security;
revoke all on quest_private.reviews from public, anon, authenticated;

-- A stable shuffle for each account and local calendar period lets us reconstruct
-- the same draw on every device and catch up for missed periods without a cron job.
create function quest_private.monthly_goals(p_owner uuid, p_start date)
returns setof quest_private.goals language sql stable strict set search_path = '' as $$
  select distinct on (g.family) g.*
  from quest_private.goals g
  where g.cadence = 'monthly' and g.family <> 'legacy'
  order by g.family, hashtextextended(p_owner::text || g.metric, p_start - date '2000-01-01'), g.metric;
$$;

create function quest_private.draw_goals(p_owner uuid, p_cadence text, p_start date)
returns setof quest_private.goals language plpgsql stable strict set search_path = '' as $$
begin
  if p_cadence = 'monthly' then
    return query select * from quest_private.monthly_goals(p_owner, p_start);
  else
    -- Exclude BOTH months a Sunday-to-Saturday week can touch. Each shared
    -- family has three choices so at least one will always be available.
    return query
      select distinct on (g.family) g.*
      from quest_private.goals g
      where g.cadence = 'weekly' and g.family <> 'legacy'
        and g.metric not in (
          select metric from quest_private.monthly_goals(p_owner, quest_private.period_start(p_start, 'monthly'))
          union
          select metric from quest_private.monthly_goals(p_owner, quest_private.period_start(p_start + 6, 'monthly'))
        )
      order by g.family, hashtextextended(p_owner::text || g.metric, p_start - date '2000-01-01'), g.metric;
  end if;
end;
$$;

-- Aggregate sessions separately so joining several exercises or sets never
-- multiplies workout minutes, notes or visits. Only checked sets count.
create function quest_private.quest_progress(p_owner uuid, p_cadence text, p_zone text, p_since date)
returns table (bucket date, counts jsonb) language sql stable strict set search_path = '' as $$
  with sessions as (
    select w.id, w.name, w.notes, (w.completed_at at time zone p_zone)::date as day_local,
      quest_private.period_start((w.completed_at at time zone p_zone)::date, p_cadence) as bucket,
      coalesce(w.duration_seconds, greatest(0,
        extract(epoch from w.completed_at - w.started_at) - w.accumulated_pause_seconds)) as seconds
    from public.workouts w
    where w.user_id = p_owner and w.completed_at >= (p_since::timestamp at time zone p_zone)
      and w.completed_at <= now()
  ), visits as (
    select bucket, count(*) as workouts, count(distinct day_local) as days,
      count(distinct quest_private.period_start(day_local, 'weekly')) as weeks,
      count(*) filter (where name ~ '[^[:space:]]' and lower(btrim(name)) <> 'workout') as named,
      count(*) filter (where notes ~ '[^[:space:]]') as notes,
      floor(sum(seconds) / 60) as minutes, count(*) filter (where seconds >= 600) as ten_minutes
    from sessions group by bucket
  ), practice as (
    select s.bucket, e.exercise_id, count(distinct s.id) as appearances,
      count(*) as sets, sum(ws.reps) as reps
    from sessions s
    join public.workout_exercises e on e.workout_id = s.id
    join public.workout_sets ws on ws.workout_exercise_id = e.id and ws.is_completed
    group by s.bucket, e.exercise_id
  ), training as (
    select bucket, count(*) as exercises, max(appearances) as repeated,
      sum(sets) as sets, sum(reps) as reps
    from practice group by bucket
  ), reviews as (
    select period_start as bucket, count(*) as reviewed
    from quest_private.reviews
    where user_id = p_owner and cadence = p_cadence and period_start >= p_since
    group by period_start
  )
  select coalesce(v.bucket, r.bucket),
    coalesce(to_jsonb(v) - 'bucket', '{}') || coalesce(to_jsonb(t) - 'bucket', '{}')
      || jsonb_build_object('reviewed', coalesce(r.reviewed, 0))
  from visits v left join training t using (bucket)
  full join reviews r using (bucket);
$$;

revoke all on function quest_private.monthly_goals(uuid, date) from public, anon, authenticated;
revoke all on function quest_private.draw_goals(uuid, text, date) from public, anon, authenticated;
revoke all on function quest_private.quest_progress(uuid, text, text, date) from public, anon, authenticated;

-- Remove spending entirely. The only optional input is a workout to review.
drop function public.sync_workout_quests(text, text);
drop function quest_private.sync_workout_quests(text, text);
create function quest_private.sync_workout_quests(p_timezone text, p_reviewed_workout_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  wardrobe quest_private.wardrobes%rowtype;
  period text;
  starts date;
  ends date;
  today date;
  revisit_from date;
  first_period date;
  earned integer;
  new_points integer := 0;
  new_goals integer;
  current_counts jsonb;
  progress jsonb := '{}';
begin
  if owner_id is null or coalesce(auth.jwt() ? 'client_id', true) then
    raise exception 'First-party sign-in required' using errcode = '42501';
  end if;

  insert into quest_private.wardrobes (user_id, timezone)
  select owner_id, coalesce((select name from pg_catalog.pg_timezone_names where name = p_timezone), 'UTC')
  where not exists (select 1 from quest_private.wardrobes where user_id = owner_id)
  on conflict do nothing;
  select * into strict wardrobe from quest_private.wardrobes where user_id = owner_id for update;

  -- Revisit the entire last synced day and all later periods. Newly imported
  -- or updated sessions can also reopen an older period without double credit.
  today := (now() at time zone wardrobe.timezone)::date;
  if wardrobe.reconciled_on is not null then
    select least(wardrobe.reconciled_on, (min(w.completed_at) at time zone wardrobe.timezone)::date)
    into revisit_from
    from public.workouts w
    where w.user_id = owner_id and w.completed_at <= now()
      and greatest(w.created_at, w.updated_at) >= (wardrobe.reconciled_on::timestamp at time zone wardrobe.timezone);
  end if;

  foreach period in array array['weekly', 'monthly'] loop
    starts := quest_private.period_start(today, period);
    ends := case when period = 'weekly' then starts + 7 else (starts + interval '1 month')::date end;
    select quest_private.period_start(
      greatest(revisit_from, (min(available_from) at time zone wardrobe.timezone)::date), period
    ) into first_period from quest_private.goals where cadence = period and family <> 'legacy';

    if p_reviewed_workout_id is not null then
      insert into quest_private.reviews (user_id, cadence, period_start, workout_id)
      select owner_id, period, starts, w.id from public.workouts w
      where w.id = p_reviewed_workout_id and w.user_id = owner_id and w.completed_at <= now()
        and exists (select 1 from quest_private.draw_goals(owner_id, period, starts) where metric = 'reviewed')
        and not exists (
          select 1 from quest_private.awards where user_id = owner_id and cadence = period
            and period_start = starts and metric = 'reviewed'
        )
      on conflict do nothing;
    end if;

    with activity as (
      select * from quest_private.quest_progress(owner_id, period, wardrobe.timezone, first_period)
    ), credits as (
      insert into quest_private.awards (user_id, cadence, period_start, metric, target, points)
      select owner_id, period, a.bucket, g.metric, g.target, g.points
      from activity a cross join lateral quest_private.draw_goals(owner_id, period, a.bucket) g
      where (a.counts ->> g.metric)::numeric >= g.target
      on conflict (user_id, cadence, period_start, metric) do nothing
      returning points
    )
    select coalesce(sum(points), 0), count(*), (select counts from activity where bucket = starts)
    into earned, new_goals, current_counts from credits;
    new_points := new_points + earned;

    progress := progress || jsonb_build_object(period, jsonb_build_object(
      'start', starts::timestamp at time zone wardrobe.timezone,
      'end', ends::timestamp at time zone wardrobe.timezone,
      'newGoals', new_goals,
      'reviewedWorkouts', array(
        select workout_id from quest_private.reviews
        where user_id = owner_id and cadence = period and period_start = starts
      ),
      'goals', (
        select jsonb_agg(jsonb_build_object(
          'metric', g.metric, 'target', g.target, 'points', g.points, 'earned', a.metric is not null,
          'progress', least(g.target, coalesce((current_counts ->> g.metric)::numeric, 0))
        ) order by g.points desc, g.family desc)
        from quest_private.draw_goals(owner_id, period, starts) g
        left join quest_private.awards a
          on a.user_id = owner_id and a.cadence = period and a.period_start = starts and a.metric = g.metric
      )
    ));
  end loop;

  if new_points > 0 or wardrobe.reconciled_on is distinct from today then
    wardrobe.balance := wardrobe.balance + new_points;
    update quest_private.wardrobes set balance = wardrobe.balance, reconciled_on = today
    where user_id = owner_id;
  end if;
  return progress || jsonb_build_object(
    'gender', (select gender from public.profiles where id = owner_id),
    'timezone', wardrobe.timezone, 'asOf', now(), 'newPoints', new_points,
    'balance', wardrobe.balance, 'top', wardrobe.top, 'bottom', wardrobe.bottom
  );
end;
$$;

create function public.sync_workout_quests(p_timezone text, p_reviewed_workout_id uuid default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select quest_private.sync_workout_quests(p_timezone, p_reviewed_workout_id);
$$;
revoke all on function quest_private.sync_workout_quests(text, uuid) from public, anon, authenticated;
revoke all on function public.sync_workout_quests(text, uuid) from public, anon, authenticated;
grant execute on function quest_private.sync_workout_quests(text, uuid) to authenticated;
grant execute on function public.sync_workout_quests(text, uuid) to authenticated;
