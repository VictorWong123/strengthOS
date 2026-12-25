import { useRef, useState } from 'react'
import { createRowEdits } from '../../lib/rowEdits'
import { supabase } from '../../lib/supabase'
import { WORKOUT_SET_COLUMNS } from '../../lib/trainingQueries'
import type { Workout, WorkoutSet } from '../../lib/types'
import { nextSetRow } from '../../lib/workoutSets'
import type { TrainingData } from '../session/useTrainingData'
import type { useWorkoutWrites } from './useWorkoutWrites'

export function useWorkoutEdits(
  { setSets, setWorkouts, workoutExercises, setsByWorkoutExerciseId }: TrainingData,
  previousSetsByExerciseId: ReadonlyMap<string, WorkoutSet[]>,
  run: ReturnType<typeof useWorkoutWrites>['run'],
) {
  const [workouts] = useState(() => createRowEdits<Workout>(setWorkouts, (id, patch) =>
    supabase.from('workouts').update(patch).eq('id', id).select('id').single().throwOnError(),
  ))
  const [sets] = useState(() => createRowEdits<WorkoutSet>(setSets, (id, patch) =>
    supabase.from('workout_sets').update(patch).eq('id', id).select('id').single().throwOnError(),
  ))
  // A deleted set keeps its unique position in Postgres until the delete commits.
  const reservedOrders = useRef(new Map<string, Map<number, 'insert' | 'delete'>>())

  function reserve(id: string, order: number, action: 'insert' | 'delete') {
    const orders = reservedOrders.current.get(id) ?? new Map()
    orders.set(order, action)
    reservedOrders.current.set(id, orders)
    return () => {
      orders.delete(order)
      if (!orders.size) reservedOrders.current.delete(id)
    }
  }

  async function insertSet(workoutExerciseId: string, exerciseId?: string) {
    const current = setsByWorkoutExerciseId.get(workoutExerciseId) ?? []
    const id = exerciseId ?? workoutExercises.find((item) => item.id === workoutExerciseId)?.exercise_id
    const previous = id ? previousSetsByExerciseId.get(id) : undefined
    const row = nextSetRow(workoutExerciseId, current, previous, reservedOrders.current.get(workoutExerciseId))
    const release = reserve(workoutExerciseId, row.set_order, 'insert')
    try {
      const { data } = await supabase.from('workout_sets').insert(row)
        .select(WORKOUT_SET_COLUMNS).single().throwOnError()
      setSets((items) => [...items, data as WorkoutSet])
    } finally {
      release()
    }
  }

  function deleteSet(set: WorkoutSet) {
    return run(async () => {
      const release = reserve(set.workout_exercise_id, set.set_order, 'delete')
      setSets((current) => current.filter((item) => item.id !== set.id))
      const confirmed = await sets.confirmedRow(set)
      try {
        await supabase.from('workout_sets').delete().eq('id', set.id).throwOnError()
      } catch (error) {
        setSets((current) => [...current, confirmed].sort((left, right) => left.set_order - right.set_order))
        throw error
      } finally {
        release()
      }
    })
  }

  return {
    insertSet,
    logger: {
      onAddSet: (id: string) => run(() => insertSet(id)),
      onUpdateSet: (row: WorkoutSet, patch: Partial<WorkoutSet>) => run(() => sets.save(row, patch)),
      onUpdateWorkout: (row: Workout, patch: Partial<Workout>) => run(() => workouts.save(row, patch)),
      onDeleteSet: deleteSet,
    },
  }
}
