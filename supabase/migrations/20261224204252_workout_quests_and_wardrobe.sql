alter table public.profiles
  add column gender text check (gender in ('male', 'female'));

-- Only the signed-in user's RPC can credit points or change a wardrobe.
create schema quest_private;
revoke all on schema quest_private from public, anon, authenticated;
grant usage on schema quest_private to authenticated;

create table quest_private.goals (
  cadence text not null check (cadence in ('weekly', 'monthly')),
  target integer not null check (target > 0),
  points integer not null check (points > 0),
  available_from timestamptz not null default now(),
  primary key (cadence, target)
);
insert into quest_private.goals (cadence, target, points) values
  ('weekly', 3, 30), ('weekly', 5, 50), ('monthly', 4, 30), ('monthly', 12, 100);

create table quest_private.awards (
  user_id uuid not null references auth.users(id) on delete cascade,
  cadence text not null,
  period_start date not null,
  target integer not null,
  points integer not null check (points > 0),
  primary key (user_id, cadence, period_start, target)
);

create table quest_private.wardrobes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  timezone text not null,
  balance integer not null default 0 check (balance >= 0),
  owned text[] not null default '{tank,jeans}',
  top text not null default 'tank' check (top = any(owned)),
  bottom text not null default 'jeans' check (bottom = any(owned))
);

alter table quest_private.goals enable row level security;
alter table quest_private.awards enable row level security;
alter table quest_private.wardrobes enable row level security;
revoke all on all tables in schema quest_private from public, anon, authenticated;

create index workouts_user_completed_idx on public.workouts (user_id, completed_at)
  where completed_at is not null;

-- Use calendar dates so Sunday and month boundaries survive daylight saving changes.
create function quest_private.period_start(day_local date, cadence text)
returns date language sql immutable strict set search_path = '' as $$
  select case when cadence = 'weekly' then day_local - extract(dow from day_local)::integer
              else date_trunc('month', day_local::timestamp)::date end;
$$;
revoke all on function quest_private.period_start(date, text) from public, anon, authenticated;

create function quest_private.sync_workout_quests(p_timezone text, p_item text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  wardrobe quest_private.wardrobes%rowtype;
  catalog constant jsonb := '{
    "tank":    {"slot": "top",    "price": 0},
    "tee":     {"slot": "top",    "price": 30},
    "jeans":   {"slot": "bottom", "price": 0},
    "joggers": {"slot": "bottom", "price": 50}
  }';
  price integer;
  period text;
  starts date;
  ends date;
  earned integer;
  new_points integer := 0;
  new_goals integer;
  workout_count integer;
  progress jsonb := '{}';
begin
  if owner_id is null or coalesce(auth.jwt() ? 'client_id', true) then
    raise exception 'First-party sign-in required' using errcode = '42501';
  end if;
  if p_item is not null and not (catalog ? p_item) then
    raise exception 'Unknown clothing item' using errcode = '22023';
  end if;

  -- Keep the first device's time zone across visits. Travel must not rebucket
  -- past workouts. Serialize credits and purchases per account across devices.
  insert into quest_private.wardrobes (user_id, timezone)
  select owner_id, coalesce((select name from pg_catalog.pg_timezone_names where name = p_timezone), 'UTC')
  where not exists (select 1 from quest_private.wardrobes where user_id = owner_id)
  on conflict do nothing;
  select * into strict wardrobe from quest_private.wardrobes where user_id = owner_id for update;

  foreach period in array array['weekly', 'monthly'] loop
    starts := quest_private.period_start((now() at time zone wardrobe.timezone)::date, period);
    ends := case when period = 'weekly' then starts + 7 else (starts + interval '1 month')::date end;

    -- Catch up on periods missed between visits, including the launch period
    -- but excluding prior history, unfinished sessions and future completions.
    with goals as (
      select target, points,
        quest_private.period_start((available_from at time zone wardrobe.timezone)::date, period) as first_period
      from quest_private.goals where cadence = period
    ), counts as (
      select quest_private.period_start((completed_at at time zone wardrobe.timezone)::date, period) as bucket,
             count(*) as workouts
      from public.workouts
      where user_id = owner_id
        and completed_at >= ((select min(first_period) from goals)::timestamp at time zone wardrobe.timezone)
        and completed_at <= now()
      group by 1
    ), credits as (
      insert into quest_private.awards (user_id, cadence, period_start, target, points)
      select owner_id, period, c.bucket, g.target, g.points
      from counts c join goals g on c.bucket >= g.first_period and c.workouts >= g.target
      on conflict (user_id, cadence, period_start, target) do nothing
      returning points
    )
    select coalesce(sum(points), 0), count(*),
           coalesce((select workouts from counts where bucket = starts), 0)
    into earned, new_goals, workout_count from credits;
    new_points := new_points + earned;

    progress := progress || jsonb_build_object(period, jsonb_build_object(
      'start', starts::timestamp at time zone wardrobe.timezone,
      'end', ends::timestamp at time zone wardrobe.timezone,
      'workouts', workout_count, 'newGoals', new_goals,
      'goals', (
        select jsonb_agg(jsonb_build_object(
          'target', g.target, 'points', g.points, 'earned', a.target is not null
        ) order by g.target)
        from quest_private.goals g
        left join quest_private.awards a
          on a.user_id = owner_id and a.cadence = period and a.period_start = starts and a.target = g.target
        where g.cadence = period
      )
    ));
  end loop;

  wardrobe.balance := wardrobe.balance + new_points;
  if p_item is not null then
    if not (p_item = any(wardrobe.owned)) then
      price := (catalog -> p_item ->> 'price')::integer;
      if wardrobe.balance < price then
        raise exception 'Not enough points' using errcode = 'P0001';
      end if;
      wardrobe.balance := wardrobe.balance - price;
      wardrobe.owned := array_append(wardrobe.owned, p_item);
    end if;
    if catalog -> p_item ->> 'slot' = 'top' then
      wardrobe.top := p_item;
    else
      wardrobe.bottom := p_item;
    end if;
  end if;

  if new_points > 0 or p_item is not null then
    update quest_private.wardrobes
    set balance = wardrobe.balance, owned = wardrobe.owned, top = wardrobe.top, bottom = wardrobe.bottom
    where user_id = owner_id;
  end if;

  return progress || jsonb_build_object(
    'gender', (select gender from public.profiles where id = owner_id),
    'timezone', wardrobe.timezone, 'asOf', now(), 'newPoints', new_points,
    'balance', wardrobe.balance, 'owned', wardrobe.owned,
    'top', wardrobe.top, 'bottom', wardrobe.bottom, 'catalog', catalog
  );
end;
$$;

create function public.sync_workout_quests(p_timezone text, p_item text default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select quest_private.sync_workout_quests(p_timezone, p_item);
$$;

revoke all on function quest_private.sync_workout_quests(text, text) from public, anon, authenticated;
revoke all on function public.sync_workout_quests(text, text) from public, anon, authenticated;
grant execute on function quest_private.sync_workout_quests(text, text) to authenticated;
grant execute on function public.sync_workout_quests(text, text) to authenticated;
