alter table public.workout_exercises
    alter constraint workout_exercises_exercise_id_fkey
    deferrable initially deferred;

alter table public.routine_exercises
    alter constraint routine_exercises_exercise_id_fkey
    deferrable initially deferred;
