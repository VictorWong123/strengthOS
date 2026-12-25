-- Switch both entry points together. A client with the original RPC signature
-- must never be able to reconcile the retired catalog as a second ledger.
alter table quest_private.wardrobes add column rotating_from timestamptz not null default now();
update quest_private.wardrobes set previous_sync = reconciled_on;

create function quest_private.reconcile(
  wardrobe quest_private.wardrobes, period text, today date, since_day date, reviewed uuid, change jsonb
) returns jsonb language plpgsql set search_path = '' as $$
declare
  owner_id uuid := wardrobe.user_id;
  zone_name text := wardrobe.timezone;
  this_start date := quest_private.period_start(today,period);
  starts date;
  board quest_private.boards;
  first_new date := quest_private.period_start((wardrobe.rotating_from at time zone wardrobe.timezone)::date,period);
  old_board boolean;
  stats jsonb;
  result jsonb;
  points int := 0;
  successes int := 0;
  bonuses int := 0;
begin
  -- Only recheck active periods, unsynced workouts and periods reopened by
  -- late imports. Evaluate weeks first so their credits count this month.
  for starts in
    select this_start union
    select quest_private.period_start((w.completed_at at time zone zone_name)::date,period)
    from public.workouts w where w.user_id=owner_id and w.completed_at<=now()
      and w.completed_at >= (quest_private.period_start(since_day,period)::timestamp at time zone zone_name)
    order by 1
  loop
    old_board := starts < first_new or coalesce(starts <= wardrobe.previous_sync,false);
    if old_board then
      board := null;
      board.user_id := owner_id;
      board.cadence := period;
      board.period_start := starts;
      select array_agg(g.metric order by g.points desc,g.family desc)
        into board.metrics from quest_private.draw_goals(owner_id,period,starts) g;
    else
      board := quest_private.ensure_board(owner_id,period,starts,zone_name);
    end if;
    if starts=this_start then
      if change->>'cadence'=period then
        board := quest_private.change_board(board,change,zone_name,today);
      end if;
      if reviewed is not null then perform quest_private.record_review(board,zone_name,reviewed); end if;
    end if;
    if old_board then
      select q.counts into stats from quest_private.quest_progress(owner_id,period,zone_name,starts) q
        where q.bucket=starts;
    else
      stats := quest_private.counts(board,zone_name);
    end if;
    result := quest_private.settle(board,coalesce(stats,'{}'),zone_name,today);
    points := points+(result->>'newPoints')::int;
    successes := successes+(result->>'newGoals')::int;
    bonuses := bonuses+(result->>'newBonus')::int;
  end loop;
  return result || jsonb_build_object('newPoints',points,'newGoals',successes,'newBonus',bonuses);
end;
$$;

create function quest_private.run_quests(p_timezone text,p_reviewed_workout_id uuid,p_change jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  wardrobe quest_private.wardrobes;
  today date;
  since_day date;
  weekly jsonb;
  monthly jsonb;
  bonuses jsonb;
  earned int;
begin
  if owner_id is null or coalesce(auth.jwt() ? 'client_id',true) then
    raise exception 'First-party sign-in required' using errcode='42501';
  end if;
  if p_change is not null and (coalesce(p_change->>'cadence','') not in ('weekly','monthly')
      or p_reviewed_workout_id is not null) then raise exception 'Invalid quest action'; end if;

  insert into quest_private.wardrobes(user_id,timezone)
    select owner_id,coalesce((select name from pg_catalog.pg_timezone_names where name=p_timezone),'UTC')
    where not exists (select from quest_private.wardrobes where user_id=owner_id)
    on conflict do nothing;
  -- One writer for this account, including multi-device swaps and refreshes.
  select * into strict wardrobe from quest_private.wardrobes where user_id=owner_id for update;
  today := (now() at time zone wardrobe.timezone)::date;
  since_day := (wardrobe.rotating_from at time zone wardrobe.timezone)::date;
  if wardrobe.reconciled_on is not null then
    select greatest(
      case when wardrobe.previous_sync is null then since_day
        else (select (min(available_from) at time zone wardrobe.timezone)::date
              from quest_private.goals where family <> 'legacy') end,
      least(wardrobe.reconciled_on,(min(w.completed_at) at time zone wardrobe.timezone)::date)
    ) into since_day from public.workouts w where w.user_id=owner_id and w.completed_at<=now()
      and greatest(w.created_at,w.updated_at)>=(wardrobe.reconciled_on::timestamp at time zone wardrobe.timezone);
  end if;

  weekly := quest_private.reconcile(wardrobe,'weekly',today,since_day,p_reviewed_workout_id,p_change);
  monthly := quest_private.reconcile(wardrobe,'monthly',today,since_day,p_reviewed_workout_id,p_change);
  bonuses := quest_private.achievements(owner_id,wardrobe.timezone,today,
    greatest(since_day,(wardrobe.rotating_from at time zone wardrobe.timezone)::date));
  earned := (weekly->>'newPoints')::int+(monthly->>'newPoints')::int+(bonuses->>'points')::int;
  if earned>0 or wardrobe.reconciled_on is distinct from today then
    update quest_private.wardrobes set balance=balance+earned,reconciled_on=today where user_id=owner_id
      returning * into wardrobe;
  end if;
  return jsonb_build_object(
    'gender',(select gender from public.profiles where id=owner_id),
    'timezone',wardrobe.timezone,'asOf',now(),'top',wardrobe.top,'bottom',wardrobe.bottom,
    'balance',wardrobe.balance,'newPoints',earned,'achievements',bonuses->'items',
    'weekly',weekly,'monthly',monthly
  );
end;
$$;

create or replace function quest_private.sync_workout_quests(p_timezone text,p_reviewed_workout_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select quest_private.run_quests(p_timezone,p_reviewed_workout_id,null);
$$;

create function public.change_workout_quest(p_timezone text,p_change jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select quest_private.run_quests(p_timezone,null,p_change);
$$;

revoke all on function quest_private.reconcile(quest_private.wardrobes,text,date,date,uuid,jsonb),
  quest_private.run_quests(text,uuid,jsonb), public.change_workout_quest(text,jsonb)
  from public, anon, authenticated;
grant execute on function quest_private.run_quests(text,uuid,jsonb),
  public.change_workout_quest(text,jsonb) to authenticated;
