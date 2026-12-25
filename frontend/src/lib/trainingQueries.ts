import type { SupabaseClient } from '@supabase/supabase-js'
import { loadPages } from './supabasePages'
import type { Routine, RoutineExercise, Workout, WorkoutExercise, WorkoutSet } from './types'

export const WORKOUT_COLUMNS = 'id, user_id, name, started_at, completed_at, notes'
export const WORKOUT_EXERCISE_COLUMNS = 'id, workout_id, exercise_id, exercise_order'
export const WORKOUT_SET_COLUMNS = 'id, workout_exercise_id, set_order, reps, weight, is_completed, notes, completed_at'
const ROUTINE_COLUMNS = 'id, user_id, name, notes, created_at, updated_at'
const ROUTINE_EXERCISE_COLUMNS = 'id, routine_id, exercise_id, exercise_order, target_sets, target_reps, notes, created_at, target_rpe, rest_seconds, timer_enabled, superset_group'
const CHILD_QUERY_ID_BATCH_SIZE = 100
const MAX_CONCURRENT_BATCHES = 4

// Fetch the complete list before an edit can replace a routine's exercises.
export async function loadRoutines(supabase: SupabaseClient) {
  const routines = await loadPages<Routine>((from, to, options) =>
    supabase.from('routines').select(ROUTINE_COLUMNS, options)
      .order('created_at', { ascending: false }).order('id').range(from, to),
  )
  if (routines.error) return { error: routines.error }

  const exercises = await loadSupabaseChildren<RoutineExercise>(
    supabase, 'routine_exercises', ROUTINE_EXERCISE_COLUMNS, 'routine_id', routines.data.map((item) => item.id), 'exercise_order',
  )
  if (exercises.error) return { error: exercises.error }
  return { error: null, routines: routines.data, exercises: exercises.data }
}

export function loadWorkouts(supabase: SupabaseClient, userId: string) {
  return loadPages<Workout>((from, to, options) =>
    supabase.from('workouts').select(WORKOUT_COLUMNS, options)
      .eq('user_id', userId)
      .order('started_at', { ascending: false }).order('id')
      .range(from, to),
  )
}

export function loadWorkoutExercises(supabase: SupabaseClient, workouts: Workout[]) {
  return loadSupabaseChildren<WorkoutExercise>(
    supabase, 'workout_exercises', WORKOUT_EXERCISE_COLUMNS, 'workout_id', workouts.map((workout) => workout.id), 'exercise_order',
  )
}

export function loadWorkoutSets(supabase: SupabaseClient, exercises: WorkoutExercise[]) {
  return loadSupabaseChildren<WorkoutSet>(
    supabase, 'workout_sets', WORKOUT_SET_COLUMNS, 'workout_exercise_id', exercises.map((item) => item.id), 'set_order',
  )
}

// Bound both URL length (parent IDs) and response size (rows per page).
async function loadSupabaseChildren<T>(
  supabase: SupabaseClient,
  table: 'workout_exercises' | 'workout_sets' | 'routine_exercises',
  columns: string,
  foreignKey: 'workout_id' | 'workout_exercise_id' | 'routine_id',
  ids: string[],
  order: string,
) {
  const data: T[] = []
  const windowSize = CHILD_QUERY_ID_BATCH_SIZE * MAX_CONCURRENT_BATCHES
  for (let offset = 0; offset < ids.length; offset += windowSize) {
    const batches: string[][] = []
    for (let i = offset; i < Math.min(ids.length, offset + windowSize); i += CHILD_QUERY_ID_BATCH_SIZE) {
      batches.push(ids.slice(i, i + CHILD_QUERY_ID_BATCH_SIZE))
    }
    // Keep page reads sequential within each batch. Promise.all restores batch
    // order even when the final, smaller request arrives first.
    const results = await Promise.all(batches.map((batch) =>
      loadPages((from, to, options) =>
        supabase.from(table).select(columns, options)
          .in(foreignKey, batch)
          .order(order).order('id')
          .range(from, to),
      ),
    ))
    for (const result of results) {
      if (result.error) return { data: null, error: result.error }
      data.push(...(result.data as T[]))
    }
  }
  return { data, error: null }
}
