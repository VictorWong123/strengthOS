-- All credits use the original unique ledger key. Only a successful insert
-- contributes to the balance, including retries from another device.
create function quest_private.credit(
  p_user uuid, p_period text, p_start date, p_metric text, p_target int, p_points int, p_day date, p_alternative boolean default false
) returns int language plpgsql set search_path = '' as $$
begin
  insert into quest_private.awards(user_id,cadence,period_start,metric,target,points,earned_on,used_alternative)
    values(p_user,p_period,p_start,p_metric,p_target,p_points,p_day,p_alternative)
    on conflict do nothing;
  return case when found then p_points else 0 end;
end;
$$;

-- Resolve the published definition for the slot. A null pool denotes an
-- existing pre-upgrade period and keeps the old targets, labels and scoring.
create function quest_private.slot(b quest_private.boards, idx int)
returns table(metric text, target int, points int, label text, lane text)
language sql stable set search_path = '' as $$
  select t.metric, quest_private.target(b,t), t.points, t.label, t.lane
  from quest_private.templates t
  where b.pool is not null and t.cadence=b.cadence and t.metric=b.metrics[idx]
  union all
  select g.metric,g.target,g.points,null,null from quest_private.goals g
  where b.pool is null and g.cadence=b.cadence and g.metric=b.metrics[idx]
  union all
  select 'choice',null,0,'Choose your fifth quest','choice' where b.metrics[idx]='choice';
$$;

create function quest_private.settle(b quest_private.boards, counts jsonb, p_zone text, p_today date)
returns jsonb language plpgsql set search_path = '' as $$
declare
  ends date := quest_private.ends_on(b.cadence,b.period_start);
  day_earned date := least(p_today,ends-1);
  bonus int := case when b.cadence='weekly' then 15 else 75 end;
  won boolean;
  filled int := 0;
  reward int;
  total int := 0;
  new_goals int := 0;
  progress int;
  goal record;
  alternate int;
  used_alternative boolean;
  details jsonb;
  goals jsonb := '[]';
  idx int;
begin
  for idx in 1..cardinality(b.metrics) loop
    select * into strict goal from quest_private.slot(b,idx);
    progress := least(coalesce(goal.target,0),coalesce((counts->>goal.metric)::numeric,0))::int;
    if goal.metric in ('compare','track') and not b.compared then
      progress := least(progress,goal.target-1);
    end if;
    -- A lighter training month must not force a PR to finish the board.
    alternate := null;
    used_alternative := false;
    if goal.lane='progress' and goal.metric<>'baseline' then
      alternate := least(4,(counts->>'baseline')::int);
      used_alternative := alternate=4 and progress < goal.target;
    end if;
    if progress >= goal.target or used_alternative then
      reward := quest_private.credit(b.user_id,b.cadence,b.period_start,goal.metric,goal.target,goal.points,day_earned,used_alternative);
      total := total+reward;
      if reward>0 then new_goals := new_goals+1; end if;
    end if;
    select a.used_alternative into used_alternative from quest_private.awards a
      where a.user_id=b.user_id and a.cadence=b.cadence and a.period_start=b.period_start and a.metric=goal.metric;
    won := found;
    -- Keep the route that actually earned the reward. A training milestone
    -- should never be presented as a new personal record.
    if used_alternative then
      goal.label := 'Check off 3 sets on 4 days';
      goal.target := 4;
      progress := 4;
    end if;
    if won then filled := filled+1; end if;
    details := jsonb_build_object(
      'metric',goal.metric, 'target',coalesce(goal.target,1), 'points',goal.points,
      'progress',progress, 'earned',won, 'alternative',alternate, 'label',replace(goal.label,'{n}',coalesce(goal.target::text,'…')),
      'needsTarget',goal.target is null and goal.metric<>'choice'
    );
    if not won and b.pool is not null and p_today < ends then
      if not b.swapped or goal.metric='choice' then
        details := details || jsonb_build_object('options',quest_private.options(b,idx));
      end if;
      if goal.metric in ('focus','track','compare') then
        details := details || jsonb_build_object('exercises',counts->'comparisons','focusId',b.focus_id);
      end if;
      if goal.metric='planned' then
        details := details || jsonb_build_object(
          'firstDay',case when b.cadence='monthly' then p_today else (
            select greatest(p_today,first_day+1) from (
              select min((completed_at at time zone p_zone)::date) as first_day
              from public.workouts where user_id=b.user_id and completed_at <= now()
                and completed_at >= (b.period_start::timestamp at time zone p_zone)
            ) d where first_day is not null
          ) end,
          'lastDay',ends-1,
          'scheduled',array(select day_planned from quest_private.plans where user_id=b.user_id
             and day_planned between p_today and ends-1 order by day_planned)
        );
      end if;
    end if;
    goals := goals || jsonb_build_array(details);
  end loop;

  reward := 0;
  if filled=cardinality(b.metrics) then
    reward := quest_private.credit(b.user_id,b.cadence,b.period_start,'complete',filled,bonus,day_earned);
    total := total+reward;
  end if;
  return jsonb_build_object(
    'start',b.period_start::timestamp at time zone p_zone, 'end',ends::timestamp at time zone p_zone,
    'period',b.period_start, 'swapped',b.swapped, 'goals',goals,
    'newPoints',total, 'newGoals',new_goals, 'completionBonus',bonus, 'bonusEarned',filled=cardinality(b.metrics),
    'newBonus',reward, 'legacy',b.pool is null,
    'reviewedWorkouts',array(select workout_id from quest_private.reviews
      where user_id=b.user_id and cadence=b.cadence and period_start=b.period_start)
  );
end;
$$;

revoke all on function quest_private.credit(uuid,text,date,text,int,int,date,boolean),
  quest_private.slot(quest_private.boards,int),
  quest_private.settle(quest_private.boards,jsonb,text,date) from public, anon, authenticated;
