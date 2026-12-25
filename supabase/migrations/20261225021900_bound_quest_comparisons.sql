-- Compare first and latest visits in the sheet using only the account's sets.
create or replace function quest_private.exercise_counts(b quest_private.boards, p_zone text, p_end date)
returns jsonb language sql stable set search_path = '' as $$
  -- Credits survive edits to old workouts. Use their frozen targets instead
  -- of recomputing prior personal records after each reward has been paid.
  with paid as (
    select metric,target from quest_private.awards
    where user_id=b.user_id and cadence=b.cadence and period_start=b.period_start
      and metric=any(b.metrics)
  ), activity as (
    select s.*, (s.stamp at time zone p_zone)::date as day,
      (s.previous_visit at time zone p_zone)::date as previous_day,
      s.gained_reps or s.gained_weight or s.gained_volume or s.heavier as improved
    from quest_private.period_performances(
      b.user_id, b.period_start::timestamp at time zone p_zone,
      p_end::timestamp at time zone p_zone,
      array(select unnest(b.metrics) except select metric from paid)
    ) s
  ), practice as (
    select exercise_id, count(distinct day) as days,
      count(distinct quest_private.period_start(day,'weekly')) as weeks,
      sum(checked) as checked, bool_or(is_new) as fresh,
      (array_agg(reps order by stamp,workout_id))[1] as first_reps,
      (array_agg(reps order by stamp desc,workout_id desc))[1] as latest_reps,
      (array_agg(load order by stamp,workout_id))[1] as first_load,
      (array_agg(load order by stamp desc,workout_id desc))[1] as latest_load
    from activity group by exercise_id
  ), actions as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',p.exercise_id,'name',e.name,'days',p.days,
      'firstReps',p.first_reps,'latestReps',p.latest_reps,
      'firstLoad',p.first_load,'latestLoad',p.latest_load
    ) order by p.days desc,e.name,p.exercise_id),'[]') as comparisons
    from practice p join public.exercises e on e.id = p.exercise_id
    where b.metrics && array['focus','compare','track']
      and (e.user_id is null or e.user_id = b.user_id)
      and (b.focus_id is null or p.exercise_id = b.focus_id)
  )
  select jsonb_build_object(
    'match_best', count(*) filter (where matched_best),
    'match_days', count(distinct day) filter (where matched_best),
    'match_two', least(count(distinct exercise_id) filter (where matched),
                       count(distinct day) filter (where matched)),
    'extra_rep', count(*) filter (where extra_rep),
    'best', count(*) filter (where improved),
    'improve_two', count(distinct exercise_id) filter (where improved),
    'volume', count(*) filter (where gained_volume),
    'rep_best', count(*) filter (where gained_reps),
    'heavier', count(*) filter (where heavier),
    'revisit', count(*) filter (where day - previous_day >= (case when b.cadence='weekly' then 14 else 30 end)),
    'last_week', count(*) filter (where previous_day between b.period_start - 7 and b.period_start - 1)
  ) || (select jsonb_build_object(
    'repeated', max(days), 'exercise_weeks', max(weeks),
    'exercise_sets', max(case when days >= 2 then p.checked else least(11,p.checked) end),
    'new_moves', count(*) filter (where fresh), 'new_repeat',max(days) filter (where fresh),
    'focus',max(days) filter (where p.exercise_id=b.focus_id),
    'track',max(days) filter (where p.exercise_id=b.focus_id),
    'compare',max(days),
    'comparisons',(select comparisons from actions)
  ) from practice p)
  || coalesce((select jsonb_object_agg(metric,target) from paid),'{}'::jsonb)
  from activity;
$$;
