import type { Workout, WorkoutExercise, WorkoutSet } from './types'

export type ExerciseHistorySession = {
  workoutId: string
  name: string
  completedAt: string
  sets: WorkoutSet[]
}

// Use the same completed sets for the logger's Previous column and the dated history.
// Keep repeated exercises in workout order and same-day workouts in separate sessions.
export function buildExerciseHistories(
  workouts: Workout[],
  exercisesByWorkout: ReadonlyMap<string, WorkoutExercise[]>,
  setsByExercise: ReadonlyMap<string, WorkoutSet[]>,
) {
  const histories = new Map<string, ExerciseHistorySession[]>()
  for (const workout of workouts) {
    if (!workout.completed_at) continue
    const blocks = [...(exercisesByWorkout.get(workout.id) ?? [])].sort((a, b) => a.exercise_order - b.exercise_order)
    for (const block of blocks) {
      const sets = (setsByExercise.get(block.id) ?? [])
        .filter((set) => set.is_completed)
        .sort((a, b) => a.set_order - b.set_order)
      if (!sets.length) continue

      const history = histories.get(block.exercise_id) ?? []
      const last = history.at(-1)
      if (last?.workoutId === workout.id) {
        last.sets.push(...sets)
      } else {
        history.push({ workoutId: workout.id, name: workout.name, completedAt: workout.completed_at, sets })
      }
      histories.set(block.exercise_id, history)
    }
  }

  const previousSets = new Map<string, WorkoutSet[]>()
  for (const [exerciseId, history] of histories) {
    history.sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
    previousSets.set(exerciseId, history[0].sets)
  }
  return { histories, previousSets }
}
