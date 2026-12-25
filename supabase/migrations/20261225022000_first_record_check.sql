-- A record has happened at least once if any later session exceeds the
-- first comparable session. We only need a yes/no answer for this award.
-- Compare the best set at each timestamp so sets within a visit never compete.
create or replace function quest_private.has_improved(p_user uuid)
returns boolean language sql stable set search_path = '' as $$
  with logged as (
    select w.id as workout_id,e.exercise_id,w.completed_at as stamp,
      coalesce(s.weight,0) as weight,s.reps
    from public.workouts w
    join public.workout_exercises e on e.workout_id=w.id
    join public.workout_sets s on s.workout_exercise_id=e.id and s.is_completed
    where w.user_id=p_user and w.completed_at<=now() and s.reps>0
  )
  select exists (
    -- More reps at the same weight, including bodyweight exercises.
    select from logged group by exercise_id,weight
    having max(reps) > (array_agg(reps order by stamp,reps desc))[1]
    union all
    select from logged group by exercise_id,reps
    having max(weight) > (array_agg(weight order by stamp,weight desc))[1]
    union all
    -- Top load and total volume need a previous positive observation.
    select from (
      select exercise_id,workout_id,stamp,max(weight) as load,sum(weight*reps) as volume
      from logged where weight>0 group by exercise_id,workout_id,stamp
    ) visits group by exercise_id
    having max(load) > (array_agg(load order by stamp,load desc))[1]
      or max(volume) > (array_agg(volume order by stamp,volume desc))[1]
  );
$$;

revoke all on function quest_private.has_improved(uuid) from public,anon,authenticated;

-- Lifetime achievements use a fixed key. A return bonus is limited to once
-- per calendar month and needs a real earlier visit, not a new signup.
create or replace function quest_private.achievements(p_user uuid,p_zone text,p_today date,p_since date)
returns jsonb language plpgsql set search_path = '' as $$
declare
  lifetime constant date := date '2000-01-01';
  visits integer;
  milestone record;
  earned int;
  total int := 0;
  items jsonb := '[]';
  comeback date;
  return_points int := 0;
begin
  select count(*) into visits from public.workouts where user_id=p_user and completed_at<=now();
  for milestone in select * from (values
      (10,50),(25,100),(50,150),(100,250),(250,500),(500,1000)
    ) as m(target,points) where m.target<=visits order by m.target
  loop
    earned := quest_private.credit(p_user,'lifetime',lifetime,'visits_'||milestone.target,
      milestone.target,milestone.points,p_today);
    if earned>0 then
      total := total+earned;
      items := items || jsonb_build_array(jsonb_build_object(
        'label',milestone.target||' workouts completed','points',earned));
    end if;
  end loop;

  if visits>=2 and not exists (select from quest_private.awards a where a.user_id=p_user
      and a.cadence='lifetime' and a.period_start=lifetime and a.metric='first_record')
    and quest_private.has_improved(p_user) then
    earned := quest_private.credit(p_user,'lifetime',lifetime,'first_record',1,50,p_today);
    total := total+earned;
    items := items || jsonb_build_array(jsonb_build_object('label','First personal best improvement','points',earned));
  end if;

  for comeback in
    select min(day) from (
      select day,lag(day) over (order by day) as previous_day from (
        select distinct (w.completed_at at time zone p_zone)::date as day
        from public.workouts w where w.user_id=p_user and w.completed_at<=now()
      ) days
    ) gaps where day >= p_since and day - previous_day >= 8
    group by quest_private.period_start(day,'monthly')
  loop
    earned := quest_private.credit(p_user,'return',quest_private.period_start(comeback,'monthly'),
      'comeback',1,15,comeback);
    return_points := return_points+earned;
  end loop;
  if return_points>0 then
    total := total+return_points;
    items := items || jsonb_build_array(jsonb_build_object('label','Welcome back','points',return_points));
  end if;
  return jsonb_build_object('points',total,'items',items);
end;
$$;
revoke all on function quest_private.achievements(uuid,text,date,date) from public, anon, authenticated;
