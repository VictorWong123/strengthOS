import { useState } from 'react'
import type { ExerciseHistorySession } from '../../lib/exerciseHistory'
import type { Exercise } from '../../lib/types'
import { ExerciseDetails } from '../ExerciseDetails'
import { ExercisePicker } from '../ExercisePicker'
import { BottomSheet, PrimaryButton } from '../ui'

type PickerMode = 'workout' | 'routine'
type ExerciseDetailSource = 'workout' | 'routine' | 'library' | 'active-workout'

export function useExerciseDialogs() {
  const [picker, setPicker] = useState<PickerMode | null>(null)
  const [details, setDetails] = useState<{ exercise: Exercise; source: ExerciseDetailSource } | null>(null)

  function close() {
    setPicker(null)
    setDetails(null)
  }

  function showDetails(exercise: Exercise, source: ExerciseDetailSource) {
    setDetails({ exercise, source })
  }

  return { picker, setPicker, details, showDetails, closeDetails: () => setDetails(null), close }
}

type Props = {
  dialogs: ReturnType<typeof useExerciseDialogs>
  exercises: Exercise[]
  histories: Map<string, ExerciseHistorySession[]>
  isLoading: boolean
  hasError: boolean
  editingRoutine: boolean
  addToRoutine: (exercise: Exercise) => void
  addToWorkout: (exercise: Exercise) => Promise<boolean>
}

export function ExerciseDialogs({
  dialogs, exercises, histories, isLoading, hasError, editingRoutine, addToRoutine, addToWorkout,
}: Props) {
  const { picker, details, setPicker, close, showDetails, closeDetails } = dialogs
  const forRoutine = details?.source === 'routine' || editingRoutine

  async function selectExercise(exercise: Exercise) {
    if (picker === 'routine') {
      addToRoutine(exercise)
      setPicker(null)
      return
    }
    setPicker(null)
    if (!await addToWorkout(exercise)) setPicker('workout')
  }

  function addFromDetails() {
    if (!details) return
    if (forRoutine) addToRoutine(details.exercise)
    close()
    if (!forRoutine) void addToWorkout(details.exercise)
  }

  return (
    <>
      <BottomSheet
        open={picker !== null}
        onClose={() => setPicker(null)}
        title={picker === 'routine' ? 'Add exercise to routine' : 'Add exercise'}
        contentClassName="bg-surface-page md:px-6"
      >
        <ExercisePicker
          exercises={exercises}
          isLoading={isLoading}
          actionLabel="Add"
          onSelect={selectExercise}
          onOpenDetails={(exercise) => showDetails(exercise, picker ?? 'workout')}
        />
      </BottomSheet>
      {details ? (
        <ExerciseDetails
          exercise={details.exercise}
          history={histories.get(details.exercise.id) ?? []}
          isLoading={isLoading}
          hasError={hasError}
          onClose={closeDetails}
          action={details.source === 'active-workout' ? null : (
            <PrimaryButton onClick={addFromDetails}>{forRoutine ? 'Add to routine' : 'Add to workout'}</PrimaryButton>
          )}
        />
      ) : null}
    </>
  )
}
