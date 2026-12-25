-- Compare completed sessions in chronological order. Sets in the same workout
-- never compete with each other. A first observation is a baseline, not a PR.
create function quest_private.performances(p_user uuid, p_until timestamptz)
returns table (
  workout_id uuid, exercise_id uuid, stamp timestamptz, checked bigint, reps bigint,
  load numeric, volume numeric, previous_visit timestamptz, is_new boolean,
  matched boolean, matched_best boolean, extra_rep boolean, gained_weight boolean,
  gained_reps boolean, heavier boolean, gained_volume boolean
) language sql stable set search_path = '' as $$
  with logged as (
    select w.id as workout_id, e.exercise_id, w.completed_at as stamp,
      coalesce(s.weight,0) as weight, s.reps
    from public.workouts w
    join public.workout_exercises e on e.workout_id = w.id
    join public.workout_sets s on s.workout_exercise_id = e.id and s.is_completed
    where w.user_id = p_user and w.completed_at < p_until and w.completed_at <= now()
  ), loads as (
    -- Compare the best set at each load once per visit. Looking up all sets
    -- again for each previous session makes long workout histories quadratic.
    select exercise_id,stamp,weight,max(reps) as reps,
      lag(max(reps)) over same_weight as prior_reps,lag(stamp) over same_weight as prior_stamp
    from logged group by exercise_id,stamp,weight
    window same_weight as (partition by exercise_id,weight order by stamp)
  ), gains as (
    select exercise_id,stamp,max(prior_stamp) as prior_stamp
    from loads where prior_reps > 0 and reps > prior_reps group by exercise_id,stamp
  ), compared as (
    select l.*,
      max(l.reps) over by_load as rep_record,
      max(l.weight) over by_reps as weight_record,
      max(l.stamp) over by_set as same_set
    from logged l
    window by_load as (partition by l.exercise_id,l.weight order by l.stamp
        range between unbounded preceding and interval '1 microsecond' preceding),
      by_reps as (partition by l.exercise_id,l.reps order by l.stamp
        range between unbounded preceding and interval '1 microsecond' preceding),
      by_set as (partition by l.exercise_id,l.weight,l.reps order by l.stamp
        range between unbounded preceding and interval '1 microsecond' preceding)
  ), sessions as (
    select c.workout_id, c.exercise_id, c.stamp, count(*) as checked, coalesce(sum(c.reps),0) as reps,
      max(c.weight) filter (where c.reps > 0) as load, sum(c.weight*c.reps) as volume,
      bool_or(c.same_set is not null and c.reps > 0) as matched,
      bool_or(c.reps > 0 and c.reps = c.rep_record) as matched_best,
      bool_or(c.rep_record > 0 and c.reps > c.rep_record) as gained_reps,
      bool_or(c.reps > 0 and c.weight > c.weight_record) as heavier
    from compared c group by c.workout_id,c.exercise_id,c.stamp
  ), compared_sessions as (
    select s.*, max(s.stamp) over earlier as prior, max(s.load) over earlier as top_load,
      max(s.volume) over earlier as top_volume
    from sessions s window earlier as (partition by s.exercise_id order by s.stamp
      range between unbounded preceding and interval '1 microsecond' preceding)
  )
  select c.workout_id, c.exercise_id, c.stamp, c.checked, c.reps, c.load, c.volume,
    c.prior, c.prior is null, c.matched, c.matched_best,
    coalesce(g.prior_stamp = c.prior,false),
    c.top_load > 0 and c.load > c.top_load, c.gained_reps, c.heavier,
    c.top_volume > 0 and c.volume > c.top_volume
  from compared_sessions c left join gains g on g.exercise_id=c.exercise_id and g.stamp=c.stamp;
$$;

-- Compare first and latest visits in the sheet using only the account's sets.
create function quest_private.exercise_counts(b quest_private.boards, p_zone text, p_end date)
returns jsonb language sql stable set search_path = '' as $$
  with activity as (
    select s.*, (s.stamp at time zone p_zone)::date as day,
      (s.previous_visit at time zone p_zone)::date as previous_day,
      s.gained_reps or s.gained_weight or s.gained_volume or s.heavier as improved
    from quest_private.performances(b.user_id, p_end::timestamp at time zone p_zone) s
    where s.stamp >= (b.period_start::timestamp at time zone p_zone)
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
    where (e.user_id is null or e.user_id = b.user_id)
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
  from activity;
$$;
revoke all on function quest_private.performances(uuid,timestamptz),
  quest_private.exercise_counts(quest_private.boards,text,date) from public, anon, authenticated;
