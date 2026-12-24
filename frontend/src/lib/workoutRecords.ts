import type { Exercise, ExerciseRecord, Workout, WorkoutExercise, WorkoutSet } from './types'
import { isLiftSet } from './analyticsSummary'

type WorkoutPr = {
  workoutExerciseId: string
  exerciseName: string
  kind: 'Max Weight' | 'Volume'
  value: number
  previous: number
  unit: string
}

export type WorkoutSummaryInput = {
  workout: Workout
  workoutExercises: WorkoutExercise[]
  setsByWorkoutExercise: ReadonlyMap<string, WorkoutSet[]>
  exerciseById: ReadonlyMap<string, Exercise>
  historicalRecordsByExerciseId: ReadonlyMap<string, ExerciseRecord>
}

// Records, charts and the finish sheet all measure one exercise block at a time.
export function measureLifts(sets: readonly WorkoutSet[]) {
  let count = 0
  let volume = 0
  let maxWeight = -Infinity
  for (const set of sets) {
    if (!isLiftSet(set)) continue
    count++
    volume += set.weight * set.reps
    maxWeight = Math.max(maxWeight, set.weight)
  }
  return count ? { count, volume, maxWeight } : null
}

export function buildHistoricalRecords(
  completedWorkouts: Workout[],
  exercises: WorkoutExercise[],
  setsByExercise: ReadonlyMap<string, WorkoutSet[]>,
) {
  const completed = new Set(completedWorkouts.map((workout) => workout.id))
  const records = new Map<string, ExerciseRecord>()
  for (const item of exercises) {
    if (!completed.has(item.workout_id)) continue
    const lifts = measureLifts(setsByExercise.get(item.id) ?? [])
    if (!lifts) continue
    const previous = records.get(item.exercise_id)
    records.set(item.exercise_id, {
      maxWeight: Math.max(previous?.maxWeight ?? 0, lifts.maxWeight),
      volume: Math.max(previous?.volume ?? 0, lifts.volume),
    })
  }
  return records
}

export function buildWorkoutSummary({
  workout,
  workoutExercises,
  setsByWorkoutExercise,
  exerciseById,
  historicalRecordsByExerciseId,
}: WorkoutSummaryInput, now = Date.now()) {
  const prs: WorkoutPr[] = []
  let totalVolume = 0
  let completedSets = 0

  for (const workoutExercise of workoutExercises) {
    const exercise = exerciseById.get(workoutExercise.exercise_id)
    const lifts = measureLifts(setsByWorkoutExercise.get(workoutExercise.id) ?? [])
    if (!lifts) continue
    const { volume: exerciseVolume, maxWeight, count } = lifts
    const previous = historicalRecordsByExerciseId.get(workoutExercise.exercise_id) ?? { maxWeight: 0, volume: 0 }
    const exerciseName = exercise?.name ?? 'Exercise'

    totalVolume += exerciseVolume
    completedSets += count

    if (maxWeight > previous.maxWeight) {
      prs.push({
        workoutExerciseId: workoutExercise.id,
        exerciseName,
        kind: 'Max Weight',
        value: maxWeight,
        previous: previous.maxWeight,
        unit: 'lb',
      })
    }

    if (exerciseVolume > previous.volume) {
      prs.push({
        workoutExerciseId: workoutExercise.id,
        exerciseName,
        kind: 'Volume',
        value: exerciseVolume,
        previous: previous.volume,
        unit: 'lb',
      })
    }
  }

  return {
    totalVolume,
    completedSets,
    durationSeconds: Math.max(0, Math.round((now - new Date(workout.started_at).getTime()) / 1000)),
    prs,
  }
}
