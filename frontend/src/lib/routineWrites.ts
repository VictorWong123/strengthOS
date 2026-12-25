import type { SupabaseClient } from '@supabase/supabase-js'
import { draftExerciseRow, routineExerciseRow, type RoutineDraft } from './routineDraft'
import type { Routine, RoutineExercise } from './types'

type RoutineSave = {
  id: string | null
  name: string
  notes: string | null
  exercises: ReturnType<typeof routineExerciseRow>[]
}

// Creation, editing and duplication all commit the entire routine in one call.
async function saveRoutine(client: SupabaseClient, routine: RoutineSave) {
  const { data, error } = await client.rpc('save_routine', {
    p_routine_id: routine.id,
    p_name: routine.name,
    p_notes: routine.notes,
    p_exercises: routine.exercises,
  })
  if (error) return { error }
  if (typeof data !== 'string' || !data) return { error: { message: 'The routine save could not be confirmed.' } }
  return { error: null, id: data }
}

export function copyRoutine(client: SupabaseClient, routine: Routine, exercises: RoutineExercise[]) {
  return saveRoutine(client, {
    id: null,
    name: `${routine.name} Copy`,
    notes: routine.notes,
    exercises: exercises.map(routineExerciseRow),
  })
}

export function saveRoutineDraft(client: SupabaseClient, draft: RoutineDraft) {
  return saveRoutine(client, {
    id: draft.routineId,
    name: draft.name.trim(),
    notes: draft.notes.trim() || null,
    exercises: draft.exercises.map(draftExerciseRow),
  })
}
