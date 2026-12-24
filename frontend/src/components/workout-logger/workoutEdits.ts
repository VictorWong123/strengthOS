import type { Dispatch, SetStateAction } from 'react'
import { supabase } from '../../lib/supabase'
import { WORKOUT_SET_COLUMNS } from '../../lib/trainingQueries'
import type { Workout, WorkoutSet } from '../../lib/types'
import { nextSetRow } from '../../lib/workoutSets'
import type { ActionContext } from '../session/actionContext'

export function workoutEdits(
  { data: training, reportError }: ActionContext,
  previousSetsByExerciseId: ReadonlyMap<string, WorkoutSet[]>,
) {
  const { setSets, setWorkouts, workoutExercises, setsByWorkoutExerciseId } = training

  async function addSet(workoutExerciseId: string, exerciseId?: string) {
    const sets = setsByWorkoutExerciseId.get(workoutExerciseId) ?? []
    const id = exerciseId ?? workoutExercises.find((item) => item.id === workoutExerciseId)?.exercise_id
    const previous = id ? previousSetsByExerciseId.get(id) : undefined
    const { data, error } = await supabase
      .from('workout_sets')
      .insert(nextSetRow(workoutExerciseId, sets, previous))
      .select(WORKOUT_SET_COLUMNS)
      .single()
    if (error) return reportError(error)
    setSets((current) => [...current, data as WorkoutSet])
  }

  async function deleteSet(set: WorkoutSet) {
    setSets((current) => current.filter((candidate) => candidate.id !== set.id))

    const { error } = await supabase.from('workout_sets').delete().eq('id', set.id)
    if (error) {
      setSets((current) => [...current, set].sort((left, right) => left.set_order - right.set_order))
      reportError(error)
    }
  }

  // Apply field edits immediately and restore the previous row if the write fails.
  async function saveEdit<T extends Workout | WorkoutSet>(
    row: T,
    patch: Partial<T>,
    setRows: Dispatch<SetStateAction<T[]>>,
    save: () => PromiseLike<{ error: { message: string } | null }>,
  ) {
    function replace(value: T) {
      setRows((rows) => rows.map((candidate) => candidate.id === row.id ? value : candidate))
    }
    replace({ ...row, ...patch })
    const { error } = await save()
    if (error) {
      replace(row)
      reportError(error)
    }
  }

  function updateWorkout(workout: Workout, patch: Partial<Workout>) {
    return saveEdit(workout, patch, setWorkouts, () => supabase.from('workouts').update(patch).eq('id', workout.id))
  }

  function updateSet(set: WorkoutSet, patch: Partial<WorkoutSet>) {
    return saveEdit(set, patch, setSets, () => supabase.from('workout_sets').update(patch).eq('id', set.id))
  }

  return { addSet, deleteSet, updateWorkout, updateSet }
}
