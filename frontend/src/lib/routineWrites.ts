import type { SupabaseClient } from '@supabase/supabase-js'
import { draftExerciseRows, routineExerciseRows, type RoutineDraft } from './routineDraft'
import { ROUTINE_COLUMNS, ROUTINE_EXERCISE_COLUMNS } from './trainingQueries'
import type { Routine, RoutineExercise } from './types'

async function createRoutine(client: SupabaseClient, fields: Pick<Routine, 'user_id' | 'name' | 'notes'>) {
  return client.from('routines').insert(fields).select(ROUTINE_COLUMNS).single()
}

export async function copyRoutine(client: SupabaseClient, routine: Routine, exercises: RoutineExercise[]) {
  const { data, error } = await createRoutine(client, {
    user_id: routine.user_id,
    name: `${routine.name} Copy`,
    notes: routine.notes,
  })
  if (error) return { error }

  const id: string = data.id
  if (exercises.length) {
    const { error: copyError } = await client.from('routine_exercises').insert(routineExerciseRows(id, exercises))
    if (copyError) {
      await client.from('routines').delete().eq('id', id)
      return { error: copyError }
    }
  }
  return { error: null, id }
}

export async function saveRoutineDraft(
  client: SupabaseClient,
  userId: string,
  draft: RoutineDraft,
  previous: RoutineExercise[],
) {
  const fields = { name: draft.name.trim(), notes: draft.notes.trim() || null }
  let routineId = draft.routineId
  if (!routineId) {
    const { data, error } = await createRoutine(client, { user_id: userId, ...fields })
    if (error) return { error }
    routineId = (data as Routine).id
  }

  // Insert replacements first, so an unsuccessful insert leaves the original rows intact.
  const { data: inserted, error } = await client.from('routine_exercises')
    .insert(draftExerciseRows(routineId, draft))
    .select(ROUTINE_EXERCISE_COLUMNS)
  if (error) {
    if (!draft.routineId) await client.from('routines').delete().eq('id', routineId)
    return { error }
  }

  if (previous.length) {
    const { error: deleteError } = await client.from('routine_exercises').delete().in('id', previous.map((item) => item.id))
    if (deleteError) {
      const insertedIds = (inserted ?? []).map((item) => item.id)
      if (insertedIds.length) await client.from('routine_exercises').delete().in('id', insertedIds)
      return { error: deleteError }
    }
  }

  const { error: updateError } = await client.from('routines').update(fields).eq('id', routineId)
  if (updateError) return { error: updateError }
  return { error: null, id: routineId }
}
