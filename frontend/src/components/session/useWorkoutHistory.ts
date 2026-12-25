import { useMemo } from 'react'
import { buildExerciseHistories } from '../../lib/exerciseHistory'
import type { QuestState } from '../../lib/quests'
import { buildHistoricalRecords } from '../../lib/workoutRecords'
import { buildWeeklySummary, weeklyWorkouts, workoutDateMs } from '../../lib/workoutSummary'
import type { TrainingData } from './useTrainingData'

export function useWorkoutHistory(data: TrainingData, questState: QuestState | null) {
  const { workouts, workoutExercises, sets, exerciseById, workoutExercisesByWorkoutId, setsByWorkoutExerciseId } = data
  const activeWorkout = useMemo(() => workouts.find((workout) => !workout.completed_at) ?? null, [workouts])
  const activeWorkoutExercises = useMemo(
    () => (activeWorkout ? workoutExercisesByWorkoutId.get(activeWorkout.id) ?? [] : []),
    [activeWorkout, workoutExercisesByWorkoutId],
  )
  const activeWorkoutSets = useMemo(
    () => activeWorkoutExercises.flatMap((item) => setsByWorkoutExerciseId.get(item.id) ?? []),
    [activeWorkoutExercises, setsByWorkoutExerciseId],
  )

  const { histories, previousSets: previousSetsByExerciseId } = useMemo(
    () => buildExerciseHistories(workouts, workoutExercisesByWorkoutId, setsByWorkoutExerciseId),
    [workouts, workoutExercisesByWorkoutId, setsByWorkoutExerciseId],
  )
  const completedWorkouts = useMemo(
    () =>
      workouts
        .filter((workout) => workout.completed_at)
        .sort((left, right) => workoutDateMs(right) - workoutDateMs(left)),
    [workouts],
  )
  const historicalRecordsByExerciseId = useMemo(
    () => buildHistoricalRecords(completedWorkouts, workoutExercises, setsByWorkoutExerciseId),
    [completedWorkouts, workoutExercises, setsByWorkoutExerciseId],
  )

  const week = useMemo(() => weeklyWorkouts(completedWorkouts, questState), [completedWorkouts, questState])
  const weeklySummary = useMemo(
    () => buildWeeklySummary(week, workoutExercisesByWorkoutId, sets, exerciseById),
    [week, workoutExercisesByWorkoutId, sets, exerciseById],
  )

  return {
    activeWorkout, activeWorkoutExercises, activeWorkoutSets,
    completedWorkouts, weeklySummary,
    histories, previousSetsByExerciseId, historicalRecordsByExerciseId,
  }
}

export type WorkoutHistory = ReturnType<typeof useWorkoutHistory>
