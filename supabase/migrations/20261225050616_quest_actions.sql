-- The same three candidates are used for rendering and validating a request.
create function quest_private.options(b quest_private.boards, idx int)
returns jsonb language sql stable set search_path = '' as $$
  with ranked as (
    select c.metric, c.label, c.points, quest_private.target(b,c) as target,
      array_position(b.pool,c.metric) as rank,
      row_number() over(partition by c.family order by array_position(b.pool,c.metric)) as preference
    from quest_private.candidates(b,idx) c
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'metric',t.metric,'points',t.points,'label',case t.metric
      when 'target_days' then 'Choose your own training days goal'
      when 'target_minutes' then 'Choose your own workout minutes goal'
      else replace(t.label,'{n}',t.target::text) end
  ) order by t.preference,t.rank), '[]')
  from (select * from ranked order by preference,rank limit 3) t;
$$;

create function quest_private.change_board(
  b quest_private.boards, p_change jsonb, p_zone text, p_today date
) returns quest_private.boards language plpgsql set search_path = '' as $$
declare
  action text := p_change->>'action';
  current_metric text := p_change->>'metric';
  val text := p_change->>'value';
  idx int := array_position(b.metrics,current_metric);
  ends date := quest_private.ends_on(b.cadence,b.period_start);
  comparison jsonb;
  required_days int;
begin
  if b.pool is null or idx is null or val is null
    or (p_change->>'period') is distinct from b.period_start::text
    or exists (
      select from quest_private.awards a where a.user_id=b.user_id and a.cadence=b.cadence
        and a.period_start=b.period_start and a.metric=current_metric
    ) then raise exception 'This quest has changed. Refresh and try again.'; end if;

  if (action='pick' and idx=5 and not b.picked)
      or (action='swap' and not b.swapped and current_metric<>'choice') then
    if not exists (select 1 from jsonb_array_elements(quest_private.options(b,idx)) opt
                   where opt->>'metric'=val) then raise exception 'Invalid quest selection'; end if;
    b.metrics[idx] := val;
    if action='pick' then b.picked := true; else b.swapped := true; end if;
    if current_metric in ('track','focus','compare') then
      b.focus_id := null;
      b.compared := false;
    end if;
  elsif action='target' and current_metric='target_days' and b.target_days is null
      and val::int between 4 and 12 then
    b.target_days := val::int;
  elsif action='target' and current_metric='target_minutes' and b.target_minutes is null
      and val::int between 60 and 360 then
    b.target_minutes := val::int;
  elsif action='plan' and current_metric='planned' and val::date >= p_today and val::date < ends then
    if b.cadence='weekly' and not exists (
      select from public.workouts w where w.user_id=b.user_id and w.completed_at <= now()
        and (w.completed_at at time zone p_zone)::date between b.period_start and val::date-1
    ) then raise exception 'Plan a different day after your first workout'; end if;
    insert into quest_private.plans(user_id,day_planned) values(b.user_id,val::date)
      on conflict do nothing;
  elsif action in ('focus','compare') and current_metric in ('focus','track','compare') then
    -- Never look up an arbitrary id supplied by a client. The chooser contains
    -- only movements actually logged by the authenticated account this period.
    select item into strict comparison from jsonb_array_elements(
      quest_private.exercise_counts(b,p_zone,ends)->'comparisons') item where item->>'id'=val;
    select target into required_days from quest_private.templates
      where cadence=b.cadence and metric=current_metric;
    if action='focus' and current_metric in ('focus','track') and b.focus_id is null then
      b.focus_id := val::uuid;
    elsif action='compare' and current_metric in ('compare','track') and (comparison->>'days')::int >= required_days
      and (current_metric='compare' or b.focus_id=val::uuid) then
      b.focus_id := val::uuid;
      b.compared := true;
    else raise exception 'This exercise is not ready for comparison'; end if;
  else
    raise exception 'Invalid quest action';
  end if;

  update quest_private.boards set metrics=b.metrics, picked=b.picked, swapped=b.swapped,
    target_days=b.target_days, target_minutes=b.target_minutes, focus_id=b.focus_id, compared=b.compared
  where user_id=b.user_id and cadence=b.cadence and period_start=b.period_start;
  return b;
end;
$$;

create function quest_private.record_review(
  b quest_private.boards, p_zone text, p_workout uuid
) returns void language sql set search_path = '' as $$
  insert into quest_private.reviews (user_id,cadence,period_start,workout_id)
  select b.user_id,b.cadence,b.period_start,w.id from public.workouts w
  where w.user_id=b.user_id and w.id=p_workout and w.completed_at <= now()
    and (b.pool is null or b.cadence='monthly'
         or w.completed_at >= (b.period_start::timestamp at time zone p_zone))
    and exists (
      select from unnest(b.metrics) m where m in ('reviewed','review_then_train')
        and not exists (
          select from quest_private.awards a where a.user_id=b.user_id and a.cadence=b.cadence
            and a.period_start=b.period_start and a.metric=m
        )
    )
  on conflict do nothing;
$$;

revoke all on function quest_private.options(quest_private.boards,int),
  quest_private.change_board(quest_private.boards,jsonb,text,date),
  quest_private.record_review(quest_private.boards,text,uuid) from public, anon, authenticated;
