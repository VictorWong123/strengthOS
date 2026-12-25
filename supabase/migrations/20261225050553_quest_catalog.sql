-- Keep the existing ledger and wardrobe. A previously shown period keeps its
-- original draw until reset. New boards only reference the new catalog.
alter table quest_private.wardrobes add column previous_sync date;
alter table quest_private.awards
  add column earned_on date,
  add column used_alternative boolean not null default false;
alter table quest_private.reviews add column reviewed_at timestamptz default now();

-- A workout can start from an empty log. Record its source when applying the
-- template, independent of both display names and later workout edits.
alter table public.workout_exercises add column source_routine_id uuid
  references public.routines(id) on delete set null;
create index workout_exercises_routine_idx on public.workout_exercises(source_routine_id)
  where source_routine_id is not null;
create policy "Only link own routines" on public.workout_exercises
  as restrictive for all to authenticated
  using (true) with check (source_routine_id is null or exists (
    select 1 from public.routines r where r.id = source_routine_id and r.user_id = (select auth.uid())
  ));

-- A lane controls the mix. A family prevents two variations of the same task.
create table quest_private.templates (
  cadence text not null check (cadence in ('weekly','monthly')),
  lane text not null,
  family text not null,
  metric text not null,
  target integer not null check (target > 0),
  points integer not null check (points > 0),
  label text not null,
  requires text,
  primary key(cadence, metric)
);

insert into quest_private.templates (cadence, lane, family, metric, target, points, label, requires) values
  ('weekly','quick','time','minutes',45,15,'Log {n} workout minutes',null),
  ('weekly','quick','sets','sets',10,15,'Check off {n} sets',null),
  ('weekly','quick','reps','reps',50,15,'Log {n} reps',null),
  ('weekly','quick','variety','exercises',5,15,'Log {n} different exercises',null),
  ('weekly','quick','record','match_best',1,15,'Match a previous best set','lift'),
  ('weekly','quick','record','extra_rep',1,20,'Do more reps at the same weight as last time','lift'),
  ('weekly','quick','discovery','new_moves',1,15,'Try a new exercise',null),
  ('weekly','quick','discovery','revisit',1,15,'Revisit an exercise after 14 days','absent'),
  ('weekly','quick','variety','muscles',3,15,'Train {n} muscle groups',null),
  ('weekly','quick','practice','last_week',1,15,'Repeat an exercise from last week','last_week'),
  ('weekly','quick','routine','new_routine',1,20,'Create a routine and use it',null),
  ('weekly','quick','routine','routine',1,15,'Finish a saved routine','routine'),

  ('weekly','return','attendance','days',2,20,'Train on {n} different days',null),
  ('weekly','return','time','fifteen',2,20,'Finish a 15+ min workout on {n} days',null),
  ('weekly','return','time','twenty',2,20,'Finish a 20+ min workout on {n} days',null),
  ('weekly','return','variety','exercise_days',2,20,'Log 3 exercises on each of {n} days',null),
  ('weekly','return','sets','set_days',2,20,'Check off 5 sets on each of {n} days',null),
  ('weekly','return','reps','rep_days',2,20,'Log 25 reps on each of {n} days',null),
  ('weekly','return','routine','routine_days',2,20,'Use a saved routine on {n} days','routine'),
  ('weekly','return','plan','planned',1,20,'Plan your next visit after a workout and follow through',null),

  ('weekly','practice','practice','repeated',2,15,'Do the same exercise on {n} days',null),
  ('weekly','practice','writing','notes',2,10,'Add workout notes on {n} training days',null),
  ('weekly','practice','reviews','reviewed',2,10,'Review workouts from {n} training days',null),
  ('weekly','practice','writing','named',2,10,'Name a workout on {n} training days',null),
  ('weekly','practice','record','match_two',2,20,'Match previous sets for 2 exercises across 2 days','lift'),
  ('weekly','practice','practice','compare',2,15,'Compare one exercise across {n} training days',null),
  ('weekly','practice','routine','different_routines',2,20,'Use 2 different routines on separate days','pair'),
  ('weekly','practice','reviews','review_then_train',1,15,'Review a workout before training on another day',null),
  ('weekly','practice','practice','focus',2,20,'Choose an exercise and practice it on {n} days',null),

  ('monthly','consistency','attendance','days',6,60,'Train on {n} different days',null),
  ('monthly','consistency','attendance','weeks',3,50,'Train in {n} different weeks',null),
  ('monthly','consistency','attendance','weekly_goals',6,60,'Complete {n} weekly quests',null),
  ('monthly','consistency','attendance','halves',4,50,'Train twice in each half of the month','first_half'),
  ('monthly','consistency','attendance','target_days',6,75,'Reach your goal of {n} training days',null),

  ('monthly','progress','record','best',1,75,'Set a new personal best','lift'),
  ('monthly','progress','record','rep_best',1,60,'Beat your rep record at the same weight','lift'),
  ('monthly','progress','record','heavier',1,60,'Lift more weight for the same reps','weighted'),
  ('monthly','progress','record','volume',1,60,'Set an exercise volume record','weighted'),
  ('monthly','progress','record','improve_two',2,75,'Improve your best on {n} exercises','two_lifts'),
  ('monthly','progress','training','baseline',4,60,'Check off 3 sets on {n} days',null),

  ('monthly','mastery','practice','exercise_weeks',3,40,'Practice one exercise in {n} weeks',null),
  ('monthly','mastery','routine','same_routine',3,40,'Complete one routine on {n} days','routine'),
  ('monthly','mastery','practice','exercise_sets',12,40,'Do {n} sets of one exercise over multiple days',null),
  ('monthly','mastery','record','match_days',2,50,'Match a previous best set on {n} days','lift'),

  ('monthly','explore','discovery','new_moves',2,40,'Try {n} new exercises',null),
  ('monthly','explore','discovery','revisit',1,40,'Revisit an exercise after 30 days','absent'),
  ('monthly','explore','variety','muscles',5,40,'Train {n} muscle groups',null),
  ('monthly','explore','discovery','new_repeat',2,50,'Try a new exercise and repeat it another day',null),
  ('monthly','explore','routine','new_routine',2,40,'Create a routine and use it on 2 days',null),
  ('monthly','explore','plan','planned',3,40,'Plan and finish {n} workouts',null),
  ('monthly','explore','practice','track',3,50,'Choose an exercise and compare it across {n} days',null),
  ('monthly','explore','reviews','reviewed',4,30,'Review {n} recent workouts',null),
  ('monthly','explore','time','target_minutes',120,50,'Reach your goal of {n} workout minutes',null);

-- Store the order AND available replacements. New history, templates or a new
-- device cannot silently change an open period or offer a different reroll.
create table quest_private.boards (
  user_id uuid not null references auth.users(id) on delete cascade,
  cadence text not null check (cadence in ('weekly','monthly')),
  period_start date not null,
  metrics text[] not null,
  pool text[] not null,
  picked boolean not null default false,
  swapped boolean not null default false,
  experienced boolean not null default false,
  target_days int check (target_days between 4 and 12),
  target_minutes int check (target_minutes between 60 and 360),
  focus_id uuid,
  compared boolean not null default false,
  primary key(user_id,cadence,period_start),
  check (cardinality(metrics) = case when cadence = 'weekly' then 3 else 5 end)
);
create table quest_private.plans (
  user_id uuid not null references auth.users(id) on delete cascade,
  day_planned date not null,
  planned_at timestamptz not null default now(),
  primary key (user_id, day_planned)
);

alter table quest_private.templates enable row level security;
alter table quest_private.boards enable row level security;
alter table quest_private.plans enable row level security;
revoke all on quest_private.templates, quest_private.boards, quest_private.plans from public, anon, authenticated;
