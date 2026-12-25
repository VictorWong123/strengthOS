-- Only compare sets in the requested period. Older workouts provide baselines,
-- never additional progress. Don't sort a user's entire history for every slot.
create or replace function quest_private.period_performances(
  p_user uuid, p_start timestamptz, p_end timestamptz, metrics text[]
) returns table (
  workout_id uuid, exercise_id uuid, stamp timestamptz, checked bigint, reps bigint,
  load numeric, previous_visit timestamptz, is_new boolean,
  matched boolean, matched_best boolean, extra_rep boolean, gained_weight boolean,
  gained_reps boolean, heavier boolean, gained_volume boolean
) language sql stable set search_path = '' as $$
  with current_sets as (
    select w.id as workout_id, e.exercise_id, w.completed_at as stamp,
      coalesce(s.weight,0) as weight, s.reps
    from public.workouts w
    join public.workout_exercises e on e.workout_id=w.id
    join public.workout_sets s on s.workout_exercise_id=e.id and s.is_completed
    where w.user_id=p_user and w.completed_at>=p_start and w.completed_at<p_end and w.completed_at<=now()
  ), earlier_sets as (
    select w.id as workout_id, e.exercise_id, w.completed_at as stamp,
      coalesce(s.weight,0) as weight, s.reps
    from public.workouts w
    join public.workout_exercises e on e.workout_id=w.id
    join public.workout_sets s on s.workout_exercise_id=e.id and s.is_completed
    where w.user_id=p_user and w.completed_at<p_start
      and e.exercise_id in (select exercise_id from current_sets)
      and metrics && array['new_moves','new_repeat','revisit','last_week','match_best','extra_rep',
        'match_two','match_days','best','rep_best','heavier','volume','improve_two']
  ), history as (
    -- Only the most recent occurrence of an exact set matters. Retaining
    -- every earlier occurrence makes long runs of identical workouts costly.
    select exercise_id,weight,reps,max(stamp) as stamp from earlier_sets
    group by exercise_id,weight,reps
    union all
    select exercise_id,weight,reps,stamp from current_sets
  ), prior_limits as (
    select exercise_id,max(stamp) as previous,max(load) as load,max(volume) as volume from (
      select exercise_id,workout_id,stamp,max(weight) filter (where reps>0) as load,
        sum(weight*reps) as volume from earlier_sets group by exercise_id,workout_id,stamp
    ) visits group by exercise_id
  ), sessions as (
    select workout_id,exercise_id,stamp,count(*) as checked,coalesce(sum(reps),0) as reps,
      max(weight) filter (where reps>0) as load,sum(weight*reps) as volume
    from current_sets group by workout_id,exercise_id,stamp
  ), limits as (
    select s.*,
      greatest(p.previous,max(s.stamp) over earlier) as prior,
      greatest(p.load,max(s.load) over earlier) as top_load,
      greatest(p.volume,max(s.volume) over earlier) as top_volume
    from sessions s left join prior_limits p using(exercise_id)
    window earlier as (partition by s.exercise_id order by s.stamp
      range between unbounded preceding and interval '1 microsecond' preceding)
  ), comparisons as (
    -- Compare each distinct working set to earlier visits only. A higher
    -- warm-up set in this workout can never become its own previous best.
    select c.workout_id,c.exercise_id,c.weight,c.reps,
      bool_or(c.weight=h.weight and c.reps=h.reps) as matched,
      max(h.reps) filter (where c.weight=h.weight) as rep_record,
      max(h.weight) filter (where c.reps=h.reps) as weight_record,
      max(h.reps) filter (where c.weight=h.weight and h.stamp=l.prior) as last_reps
    from current_sets c join limits l using(workout_id,exercise_id)
    join history h on h.exercise_id=c.exercise_id and h.stamp<c.stamp
    where c.reps>0 and metrics && array['match_best','extra_rep','match_two','match_days',
      'best','rep_best','heavier','improve_two']
    group by c.workout_id,c.exercise_id,c.weight,c.reps
  ), results as (
    select workout_id,exercise_id,bool_or(matched) as matched,bool_or(reps=rep_record) as matched_best,
      bool_or(last_reps>0 and reps>last_reps) as extra_rep,
      bool_or(rep_record>0 and reps>rep_record) as gained_reps,bool_or(weight>weight_record) as heavier
    from comparisons group by workout_id,exercise_id
  )
  select l.workout_id,l.exercise_id,l.stamp,l.checked,l.reps,l.load,l.prior,l.prior is null,
    r.matched,r.matched_best,r.extra_rep,l.top_load>0 and l.load>l.top_load,
    r.gained_reps,r.heavier,l.top_volume>0 and l.volume>l.top_volume
  from limits l left join results r using(workout_id,exercise_id);
$$;

revoke all on function quest_private.period_performances(uuid,timestamptz,timestamptz,text[])
  from public,anon,authenticated;
