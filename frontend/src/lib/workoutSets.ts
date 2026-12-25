import type { RoutineExercise, WorkoutExercise, WorkoutSet } from './types'

function buildSetInsertPayload(workoutExerciseId: string, setOrder: number, defaultSet: WorkoutSet | null) {
  return {
    workout_exercise_id: workoutExerciseId,
    set_order: setOrder,
    weight: defaultSet?.weight ?? null,
    reps: defaultSet?.reps ?? null,
  }
}

// Deleted sets can leave gaps. Append after the last actual position but
// choose defaults by the number of sets still in this exercise.
export function nextSetRow(
  workoutExerciseId: string,
  current: WorkoutSet[],
  previous: WorkoutSet[] = [],
  reserved: ReadonlyMap<number, 'insert' | 'delete'> = new Map(),
) {
  const last = [...current].sort((a, b) => a.set_order - b.set_order).at(-1)
  const order = Math.max(last?.set_order ?? -1, ...reserved.keys()) + 1
  const inserting = [...reserved.values()].filter((change) => change === 'insert').length
  return buildSetInsertPayload(workoutExerciseId, order, previous[current.length + inserting] ?? last ?? null)
}

export function routineSetRows(
  exercises: WorkoutExercise[],
  templates: RoutineExercise[],
  previousSetsByExerciseId: ReadonlyMap<string, WorkoutSet[]>,
) {
  return exercises.flatMap((item, index) => {
    const template = templates[index]
    const targetSets = Math.max(template?.target_sets ?? 1, 1)
    const previous = template && previousSetsByExerciseId.get(template.exercise_id)
    return Array.from({ length: targetSets }, (_, setIndex) =>
      buildSetInsertPayload(item.id, setIndex, previous?.[setIndex] ?? null),
    )
  })
}
