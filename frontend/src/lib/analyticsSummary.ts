import type { Exercise, Workout, WorkoutExercise, WorkoutSet } from './types'

export type PersonalRecord = {
  exerciseId: string
  exerciseName: string
  date: Date
  weight: number
}

export type MuscleGroupVolume = {
  muscle: string
  percentage: number
}

type SummaryInput = {
  exercises: Exercise[]
  workouts: Workout[]
  workoutExercises: WorkoutExercise[]
  sets: WorkoutSet[]
}

type Lift = PersonalRecord & {
  muscle: string
  volume: number
}

// Volume and weight records require a completed set with both weight and reps.
export function isLiftSet(set: WorkoutSet): set is WorkoutSet & { weight: number; reps: number } {
  return Boolean(set.is_completed && set.weight && set.reps)
}

export function buildAnalyticsSummary({ exercises, workouts, workoutExercises, sets }: SummaryInput, days: number | null, now = new Date()) {
  const start = new Date(now)
  if (days !== null) start.setDate(start.getDate() - days)
  const lifts = buildLifts(exercises, workouts, workoutExercises, sets)
    .filter((lift) => lift.date <= now && (days === null || lift.date >= start))
  return {
    personalRecords: findPersonalRecords(lifts),
    muscleGroups: buildMuscleGroups(lifts),
  }
}

function buildLifts(exercises: Exercise[], workouts: Workout[], workoutExercises: WorkoutExercise[], sets: WorkoutSet[]) {
  const exerciseById = new Map(exercises.map((exercise) => [exercise.id, exercise]))
  const workoutById = new Map(workouts.map((workout) => [workout.id, workout]))
  const workoutExerciseById = new Map(workoutExercises.map((item) => [item.id, item]))
  const lifts: Lift[] = []
  for (const set of sets) {
    if (!isLiftSet(set)) continue
    const item = workoutExerciseById.get(set.workout_exercise_id)
    const workout = item ? workoutById.get(item.workout_id) : undefined
    const exercise = item ? exerciseById.get(item.exercise_id) : undefined
    if (!workout?.completed_at || !exercise) continue
    lifts.push({
      date: new Date(workout.completed_at),
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      muscle: exercise.primary_muscle ?? 'Uncategorized',
      weight: set.weight,
      volume: set.weight * set.reps,
    })
  }
  return lifts
}

function findPersonalRecords(lifts: Lift[]) {
  const records = new Map<string, PersonalRecord>()
  for (const { exerciseId, exerciseName, date, weight } of lifts) {
    const best = records.get(exerciseId)
    if (!best || weight > best.weight || (weight === best.weight && date < best.date)) {
      records.set(exerciseId, { exerciseId, exerciseName, date, weight })
    }
  }
  return [...records.values()].sort((left, right) => right.date.getTime() - left.date.getTime())
}

function buildMuscleGroups(lifts: Lift[]) {
  const volumeByMuscle = new Map<string, number>()
  for (const lift of lifts) {
    volumeByMuscle.set(lift.muscle, (volumeByMuscle.get(lift.muscle) ?? 0) + lift.volume)
  }
  const total = [...volumeByMuscle.values()].reduce((sum, volume) => sum + volume, 0)
  return [...volumeByMuscle.entries()]
    .map(([muscle, volume]): MuscleGroupVolume => ({ muscle, percentage: total ? Math.round((volume / total) * 100) : 0 }))
    .sort((left, right) => right.percentage - left.percentage)
}
