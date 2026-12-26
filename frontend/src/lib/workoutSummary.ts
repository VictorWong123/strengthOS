import { formatNumber } from './formatters'
import type { QuestState } from './quests'
import { summarizeExercises } from './training'
import { isLiftSet } from './analyticsSummary'
import type { Exercise, Workout, WorkoutExercise, WorkoutSet } from './types'

export type WorkoutIndex = {
  workoutExercisesByWorkoutId: ReadonlyMap<string, readonly WorkoutExercise[]>
  setsByWorkoutExerciseId: ReadonlyMap<string, readonly WorkoutSet[]>
  exerciseById: ReadonlyMap<string, Exercise>
}

export type WeeklySummary = {
  workoutCount: number
  poundsLifted: number
  exercisesCompleted: number
  heaviestExercise: string | null
}

export function workoutDateMs(workout: Workout) {
  return new Date(workout.completed_at ?? workout.started_at).getTime()
}

export function weeklyWorkouts(completedWorkouts: readonly Workout[], questState: QuestState | null, now = Date.now()) {
  const start = questState ? Date.parse(questState.weekly.start) : startOfSunday(now)
  const end = questState ? Date.parse(questState.weekly.end) : Infinity
  const asOf = questState ? Date.parse(questState.asOf) : now
  return completedWorkouts.filter((workout) => {
    const time = workoutDateMs(workout)
    return time >= start && time < end && time <= asOf
  })
}

function startOfSunday(now: number) {
  const date = new Date(now)
  date.setHours(0, 0, 0, 0)
  return date.setDate(date.getDate() - date.getDay())
}

export function buildWeeklySummary(
  workouts: readonly Workout[],
  exercisesByWorkout: WorkoutIndex['workoutExercisesByWorkoutId'],
  sets: readonly WorkoutSet[],
  exerciseById: WorkoutIndex['exerciseById'],
): WeeklySummary {
  const weeklyExercises = new Map<string, WorkoutExercise>()
  for (const workout of workouts) {
    for (const block of exercisesByWorkout.get(workout.id) ?? []) {
      weeklyExercises.set(block.id, block)
    }
  }

  // Preserve the original set order so the first lift wins a tie.
  const completedBlocks = new Set<string>()
  let poundsLifted = 0
  let heaviestWeight = 0
  let heaviestExercise: string | null = null
  for (const set of sets) {
    const block = weeklyExercises.get(set.workout_exercise_id)
    if (!block || !isLiftSet(set)) continue
    completedBlocks.add(block.id)
    poundsLifted += set.weight * set.reps
    if (set.weight > heaviestWeight) {
      heaviestWeight = set.weight
      heaviestExercise = exerciseById.get(block.exercise_id)?.name ?? 'Unknown exercise'
    }
  }

  return {
    workoutCount: workouts.length,
    poundsLifted,
    exercisesCompleted: completedBlocks.size,
    heaviestExercise,
  }
}

function orderedBlocks(blocks: readonly WorkoutExercise[] | undefined) {
  return [...(blocks ?? [])].sort((left, right) => left.exercise_order - right.exercise_order)
}

// Recent rows only need exercise names. Read and sort sets when opening the sheet.
export function buildWorkoutPreview(
  blocks: readonly WorkoutExercise[] | undefined,
  exerciseById: WorkoutIndex['exerciseById'],
) {
  const names = orderedBlocks(blocks).map((block) => exerciseById.get(block.exercise_id)?.name ?? 'Unknown exercise')
  return {
    count: names.length,
    summary: names.length ? summarizeExercises(names) : 'No exercises logged.',
  }
}

export function buildWorkoutDetails(
  blocks: readonly WorkoutExercise[] | undefined,
  setsByExercise: WorkoutIndex['setsByWorkoutExerciseId'],
  exerciseById: WorkoutIndex['exerciseById'],
) {
  let completedSets = 0
  let totalVolume = 0
  const details = orderedBlocks(blocks).map((block) => {
    const sets = [...(setsByExercise.get(block.id) ?? [])].sort((left, right) => left.set_order - right.set_order)
    // Unlike weekly lift totals, details include all completed sets, even unweighted ones.
    for (const set of sets) {
      if (!set.is_completed) continue
      completedSets++
      totalVolume += (set.weight ?? 0) * (set.reps ?? 0)
    }
    return { id: block.id, exercise: exerciseById.get(block.exercise_id) ?? null, sets }
  })
  return { details, completedSets, totalVolume }
}

export function formatWorkoutSet(set: WorkoutSet) {
  const status = set.is_completed ? '' : ' planned'
  if (set.weight !== null && set.reps !== null) return `${formatNumber(set.weight)} lb x ${set.reps}${status}`
  if (set.weight !== null) return `${formatNumber(set.weight)} lb${status}`
  if (set.reps !== null) return `${set.reps} reps${status}`
  return set.is_completed ? 'Completed' : 'Not completed'
}
