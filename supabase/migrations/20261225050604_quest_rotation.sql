-- Rank only within one cadence. The week that straddles a month boundary
-- keeps its own board; the monthly draw has no influence on it.
create function quest_private.quest_pool(
  p_user uuid, p_cadence text, p_start date, p_zone text
) returns text[] language sql stable set search_path = '' as $$
  with history as (
    select e.exercise_id, max((w.completed_at at time zone p_zone)::date) as last_day,
      bool_or(s.reps > 0) as lift, bool_or(s.weight > 0 and s.reps > 0) as weighted
    from public.workouts w
    join public.workout_exercises e on e.workout_id = w.id
    join public.workout_sets s on s.workout_exercise_id = e.id and s.is_completed
    where w.user_id = p_user and w.completed_at < (p_start::timestamp at time zone p_zone)
    group by e.exercise_id
  ), eligible as (
    select array_remove(array[
      case when count(*) filter (where lift) > 0 then 'lift' end,
      case when count(*) filter (where lift) > 1 then 'two_lifts' end,
      case when bool_or(weighted) then 'weighted' end,
      case when max(last_day) >= p_start - 7 then 'last_week' end,
      case when min(last_day) <= p_start - (case when p_cadence = 'weekly' then 14 else 30 end) then 'absent' end,
      case when (now() at time zone p_zone)::date < p_start + 13 then 'first_half' end
    ],null) || (
      select array_remove(array[
        case when count(*) > 0 then 'routine' end,
        case when count(*) > 1 then 'pair' end
      ],null) from public.routines r
      where r.user_id = p_user and exists (
        select from public.routine_exercises e where e.routine_id = r.id
      )
    ) as requirements from history
  ), history_draws as (
    select m.metric, b.period_start
    from quest_private.boards b cross join lateral unnest(b.metrics) m(metric)
    where b.user_id = p_user and b.cadence = p_cadence and b.period_start <> p_start
      and b.period_start between p_start - 180 and p_start + 180
    union all
    -- Include the last visible pre-upgrade week in the first new draw.
    select g.metric,p_start-7 from quest_private.wardrobes w
    cross join lateral quest_private.draw_goals(w.user_id,'weekly',p_start-7) g
    where p_cadence='weekly' and w.user_id=p_user
      and w.previous_sync between p_start-7 and p_start-1
  ), recent as (
    select metric,min(abs(period_start-p_start)) as distance from history_draws group by metric
  )
  select array_agg(t.metric order by
    -- Prefer a fresh objective, then the least recently assigned one. A small
    -- eligible pool can relax the cooldown, never the consecutive-week rule.
    coalesce(r.distance <= (case when p_cadence = 'weekly' then 21 else 31 end),false),
    exists (select from history_draws last_draw join quest_private.templates old
      on old.cadence=p_cadence and old.metric=last_draw.metric
      where old.family=t.family and last_draw.period_start=p_start-7),
    r.distance desc nulls first,
    hashtextextended(p_user::text || t.metric, p_start - date '2000-01-01'), t.metric)
  from quest_private.templates t cross join eligible e left join recent r using(metric)
  where t.cadence = p_cadence and (t.requires is null or t.requires = any(e.requirements))
    and (p_cadence <> 'weekly' or r.distance is distinct from 7);
$$;

-- Keep distinct families across every draw, swap and personal choice.
create function quest_private.candidates(p_board quest_private.boards, p_slot int)
returns setof quest_private.templates language sql stable set search_path = '' as $$
  with eligible as (
    select t as template, u.rank, case
      -- Always keep weeks distinct. Use a second or third week back only
      -- if no other eligible replacement exists in the same lane.
      when p_board.cadence='weekly' and exists (
        select from quest_private.boards past where past.user_id=p_board.user_id
          and past.cadence='weekly' and past.period_start between p_board.period_start-21 and p_board.period_start-8
          and t.metric=any(past.metrics)
      ) then 1
      -- A beginner may have only one eligible progress or mastery goal.
      -- Offer another objective instead of leaving that slot unswappable.
      when p_board.cadence='monthly' and p_slot < 5 and
        t.lane <> (array['consistency','progress','mastery','explore'])[p_slot] then 1
      else 0 end as fallback
    from unnest(p_board.pool) with ordinality u(metric, rank)
    join quest_private.templates t on t.cadence=p_board.cadence and t.metric=u.metric
    where (case when p_board.cadence='weekly'
      then t.lane = (array['quick','return','practice'])[p_slot]
      else t.lane = (array['consistency','progress','mastery','explore'])[p_slot]
        or ((p_slot=5 or p_board.metrics[p_slot] is not null) and t.lane in ('explore','mastery')) end)
      and not (t.metric = any(p_board.metrics))
      and not exists (
        select from unnest(p_board.metrics) with ordinality m(metric, slot)
        join quest_private.templates used on used.cadence=t.cadence and used.metric=m.metric
        where m.slot <> p_slot and (
          used.family=t.family or
          -- Practicing in three weeks also guarantees training in three weeks.
          (used.metric in ('weeks','exercise_weeks') and t.metric in ('weeks','exercise_weeks'))
        )
      )
  )
  select (template).* from eligible
  where fallback=(select min(fallback) from eligible)
  order by rank;
$$;

create function quest_private.ensure_board(p_user uuid, p_cadence text, p_start date, p_zone text)
returns quest_private.boards language plpgsql set search_path = '' as $$
declare
  board quest_private.boards;
  idx int;
  chosen text;
begin
  select * into board from quest_private.boards
    where user_id = p_user and cadence = p_cadence and period_start = p_start;
  if found then return board; end if;

  board.user_id := p_user;
  board.cadence := p_cadence;
  board.period_start := p_start;
  board.metrics := '{}';
  board.pool := quest_private.quest_pool(p_user, p_cadence, p_start, p_zone);
  board.swapped := false;
  board.picked := p_cadence = 'weekly';
  board.compared := false;
  select count(distinct (w.completed_at at time zone p_zone)::date) >= 11
    into board.experienced from public.workouts w where w.user_id = p_user
    and w.completed_at >= ((p_start - 28)::timestamp at time zone p_zone)
    and w.completed_at < (p_start::timestamp at time zone p_zone);

  for idx in 1..(case when board.picked then 3 else 4 end) loop
    select metric into strict chosen from quest_private.candidates(board,idx) limit 1;
    board.metrics := array_append(board.metrics, chosen);
  end loop;
  -- The fifth slot is held for an explicit choice. It cannot silently earn
  -- points or use up the free swap while someone is deciding.
  if not board.picked then board.metrics := array_append(board.metrics, 'choice'); end if;
  insert into quest_private.boards select board.*;
  return board;
end;
$$;

create function quest_private.target(p_board quest_private.boards, t quest_private.templates)
returns integer language sql immutable set search_path = '' as $$
  select case
    when t.metric = 'target_days' then p_board.target_days
    when t.metric = 'target_minutes' then p_board.target_minutes
    when not p_board.experienced then t.target
    when t.metric = 'days' and t.cadence = 'monthly' then 9
    when t.cadence = 'weekly' and t.metric in ('sets','minutes','reps','exercises') then ceil(t.target * 1.2)::int
    else t.target end;
$$;

revoke all on function quest_private.quest_pool(uuid,text,date,text),
  quest_private.candidates(quest_private.boards,int),
  quest_private.ensure_board(uuid,text,date,text),
  quest_private.target(quest_private.boards,quest_private.templates)
from public, anon, authenticated;
