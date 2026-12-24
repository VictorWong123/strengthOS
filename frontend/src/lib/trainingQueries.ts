import type { SupabaseClient } from '@supabase/supabase-js'
import { loadPages } from './supabasePages'
import type { Workout, WorkoutExercise, WorkoutSet } from './types'

export const WORKOUT_COLUMNS = 'id, user_id, name, started_at, completed_at, notes'
export const WORKOUT_EXERCISE_COLUMNS = 'id, workout_id, exercise_id, exercise_order'
export const WORKOUT_SET_COLUMNS = 'id, workout_exercise_id, set_order, reps, weight, is_completed, notes, completed_at'
export const ROUTINE_COLUMNS = 'id, user_id, name, notes, created_at, updated_at'
export const ROUTINE_EXERCISE_COLUMNS = 'id, routine_id, exercise_id, exercise_order, target_sets, target_reps, notes, created_at'
const CHILD_QUERY_ID_BATCH_SIZE = 100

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
  table: 'workout_exercises' | 'workout_sets',
  columns: string,
  foreignKey: 'workout_id' | 'workout_exercise_id',
  ids: string[],
  order: string,
) {
  const data: T[] = []
  for (let offset = 0; offset < ids.length; offset += CHILD_QUERY_ID_BATCH_SIZE) {
    const batch = ids.slice(offset, offset + CHILD_QUERY_ID_BATCH_SIZE)
    const result = await loadPages((from, to, options) =>
      supabase.from(table).select(columns, options)
        .in(foreignKey, batch)
        .order(order).order('id')
        .range(from, to),
    )
    if (result.error) return { data: null, error: result.error }
    data.push(...(result.data as T[]))
  }
  return { data, error: null }
}
