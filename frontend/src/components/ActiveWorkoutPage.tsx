import type { ReactNode } from 'react'
import type { Exercise, ExerciseRecord, Workout, WorkoutExercise, WorkoutSet } from '../lib/types'
import { WorkoutLogger } from './WorkoutLogger'
import type { WorkoutRest } from './workout-logger/useWorkoutRest'
import { MobileHeader } from './ui'

type ActiveWorkoutPageProps = {
  banners: ReactNode
  isLoading: boolean
  workout: Workout | null
  rest: WorkoutRest
  workoutExercises: WorkoutExercise[]
  sets: WorkoutSet[]
  exerciseById: Map<string, Exercise>
  previousSetsByExerciseId: Map<string, WorkoutSet[]>
  historicalRecordsByExerciseId: Map<string, ExerciseRecord>
  onCreateWorkout: () => void
  onOpenExercisePicker: () => void
  onOpenExerciseDetails: (exercise: Exercise) => void
  onAddSet: (workoutExerciseId: string) => void
  onUpdateSet: (set: WorkoutSet, patch: Partial<WorkoutSet>) => void
  onDeleteSet: (set: WorkoutSet) => void
  onFinishWorkout: () => void
  onDiscardWorkout: () => void
  onUpdateWorkout: (workout: Workout, patch: Partial<Workout>) => void
}

export function ActiveWorkoutPage({
  banners,
  isLoading,
  workout,
  rest,
  workoutExercises,
  sets,
  exerciseById,
  previousSetsByExerciseId,
  historicalRecordsByExerciseId,
  onCreateWorkout,
  onOpenExercisePicker,
  onOpenExerciseDetails,
  onAddSet,
  onUpdateSet,
  onDeleteSet,
  onFinishWorkout,
  onDiscardWorkout,
  onUpdateWorkout,
}: ActiveWorkoutPageProps) {
  return (
    <div className="space-y-2">
      <MobileHeader
        title={<h1 className="text-3xl font-bold tracking-tight">Active Workout</h1>}
        subtitle="Keep logging. Progress saves to the existing workout tables."
      />
      {banners}
      <WorkoutLogger
        isLoading={isLoading}
        workout={workout}
        rest={rest}
        workoutExercises={workoutExercises}
        sets={sets}
        exerciseById={exerciseById}
        previousSetsByExerciseId={previousSetsByExerciseId}
        historicalRecordsByExerciseId={historicalRecordsByExerciseId}
        onCreateWorkout={onCreateWorkout}
        onOpenExercisePicker={onOpenExercisePicker}
        onOpenExerciseDetails={onOpenExerciseDetails}
        onAddSet={onAddSet}
        onUpdateSet={onUpdateSet}
        onDeleteSet={onDeleteSet}
        onFinishWorkout={onFinishWorkout}
        onDiscardWorkout={onDiscardWorkout}
        onUpdateWorkout={onUpdateWorkout}
      />
    </div>
  )
}
