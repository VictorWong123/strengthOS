import { useEffect, useMemo, useState } from 'react'
import type { Exercise, ExerciseRecord, Workout, WorkoutExercise, WorkoutSet } from '../lib/types'
import { groupBy } from '../lib/collections'
import {
  ConfirmDialog, EmptyState, FixedBottomActions, LoadingSkeleton, PrimaryButton, SecondaryButton, SurfaceCard,
} from './ui'
import { ActiveWorkoutExerciseCard } from './workout-logger/ActiveWorkoutExerciseCard'
import { FinishWorkoutSheet } from './workout-logger/FinishWorkoutSheet'
import { RestDurationSheet } from './workout-logger/RestDurationSheet'
import { WorkoutHeader } from './workout-logger/WorkoutHeader'
import { useRestSettings } from './workout-logger/useRestSettings'
import type { WorkoutRest } from './workout-logger/useWorkoutRest'

export type WorkoutLoggerProps = {
  isLoading?: boolean
  isClosing: boolean
  writeFailure: number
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

export function WorkoutLogger({
  isLoading = false,
  isClosing,
  writeFailure,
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
}: WorkoutLoggerProps) {
  const setsByWorkoutExercise = useMemo(
    () => groupBy(sets, (set) => set.workout_exercise_id, (a, b) => a.set_order - b.set_order),
    [sets],
  )
  const settings = useRestSettings(workout?.id, rest)
  const [isFinishSheetOpen, setIsFinishSheetOpen] = useState(false)
  const [isDiscardConfirmOpen, setIsDiscardConfirmOpen] = useState(false)

  useEffect(() => {
    if (isClosing) return
    setIsFinishSheetOpen(false)
    setIsDiscardConfirmOpen(false)
  }, [workout?.id, writeFailure, isClosing])

  if (!workout && isLoading) {
    return (
      <SurfaceCard className="space-y-4">
        <LoadingSkeleton className="h-5 w-40" />
        <LoadingSkeleton className="h-24" />
        <LoadingSkeleton className="h-24" />
      </SurfaceCard>
    )
  }

  if (!workout) {
    return (
      <EmptyState
        title="No active workout"
        description="Start an empty workout or begin one from a saved routine."
        action={<PrimaryButton onClick={onCreateWorkout}>Start empty workout</PrimaryButton>}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4 pb-20">
      <WorkoutHeader
        key={workout.id}
        workout={workout}
        rest={rest}
        workoutRestSeconds={settings.workoutRestSeconds}
        onChangeDefaultRest={settings.editDefault}
        onUpdateWorkout={onUpdateWorkout}
      />

      <div className="space-y-4">
        {workoutExercises.length ? (
          workoutExercises.map((item) => {
            const exercise = exerciseById.get(item.exercise_id)
            return (
              <ActiveWorkoutExerciseCard
                key={item.id}
                exercise={exercise ?? null}
                sets={setsByWorkoutExercise.get(item.id) ?? []}
                previousSets={previousSetsByExerciseId.get(item.exercise_id) ?? []}
                onOpenDetails={() => { if (exercise) onOpenExerciseDetails(exercise) }}
                onAddSet={() => onAddSet(item.id)}
                workoutRestSeconds={settings.workoutRestSeconds}
                restSecondsOverride={rest.overrides.get(item.id) ?? null}
                onStartRestTimer={rest.start}
                onChangeRestSeconds={() => settings.editExercise(item.id, exercise?.name ?? null)}
                onUpdateSet={onUpdateSet}
                onDeleteSet={onDeleteSet}
              />
            )
          })
        ) : (
          <EmptyState
            title="Add your first exercise"
            description="Use the exercise library to build the workout."
            action={<PrimaryButton onClick={onOpenExercisePicker}>Browse exercises</PrimaryButton>}
          />
        )}
      </div>

      <FixedBottomActions className="gap-2">
        <SecondaryButton className="flex-1 px-1 text-sm min-[375px]:text-base" onClick={onOpenExercisePicker}>
          Add exercise
        </SecondaryButton>
        <PrimaryButton className="flex-1 px-1 text-sm min-[375px]:text-base" onClick={() => setIsFinishSheetOpen(true)}>
          Finish workout
        </PrimaryButton>
      </FixedBottomActions>

      <FinishWorkoutSheet
        open={isFinishSheetOpen}
        isClosing={isClosing}
        workout={workout}
        workoutExercises={workoutExercises}
        setsByWorkoutExercise={setsByWorkoutExercise}
        exerciseById={exerciseById}
        historicalRecordsByExerciseId={historicalRecordsByExerciseId}
        onClose={() => { if (!isClosing) setIsFinishSheetOpen(false) }}
        onSave={onFinishWorkout}
        onDiscard={() => setIsDiscardConfirmOpen(true)}
      />

      <ConfirmDialog
        open={isDiscardConfirmOpen}
        onClose={() => { if (!isClosing) setIsDiscardConfirmOpen(false) }}
        title="Discard workout?"
        description="This permanently deletes this workout, its exercises, and all logged sets."
        footer={
          <div className="flex gap-3">
            <SecondaryButton className="flex-1" disabled={isClosing} onClick={() => setIsDiscardConfirmOpen(false)}>
              Keep editing
            </SecondaryButton>
            <PrimaryButton className="flex-1 bg-accent-danger active:bg-red-800" disabled={isClosing} onClick={onDiscardWorkout}>
              Discard
            </PrimaryButton>
          </div>
        }
      >
        <div className="rounded-card border border-accent-danger/20 bg-surface-danger p-3 text-sm text-text-secondary">
          This action cannot be undone. Finish the workout instead if you want it saved in your history.
        </div>
      </ConfirmDialog>

      <RestDurationSheet {...settings.sheetProps} />
    </div>
  )
}
