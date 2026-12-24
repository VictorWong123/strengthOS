import { Plus } from 'lucide-react'
import type { Exercise, WorkoutSet } from '../../lib/types'
import { ExerciseSummary } from '../ExerciseSummary'
import { IconButton, SecondaryButton, SurfaceCard, TimerIconButton } from '../ui'
import { SetRow } from './SetRow'
import { formatPreviousSet, formatRestDuration } from './formatters'

export function ActiveWorkoutExerciseCard({
  exercise,
  sets,
  previousSets,
  onAddSet,
  workoutRestSeconds,
  restSecondsOverride,
  onStartRestTimer,
  onChangeRestSeconds,
  onOpenDetails,
  onUpdateSet,
  onDeleteSet,
}: {
  exercise: Exercise | null
  sets: WorkoutSet[]
  previousSets: WorkoutSet[]
  onAddSet: () => void
  workoutRestSeconds: number
  restSecondsOverride: number | null
  onStartRestTimer: (seconds: number) => void
  onChangeRestSeconds: () => void
  onOpenDetails: () => void
  onUpdateSet: (set: WorkoutSet, patch: Partial<WorkoutSet>) => void
  onDeleteSet: (set: WorkoutSet) => void
}) {
  const effectiveRestSeconds = restSecondsOverride ?? workoutRestSeconds

  return (
    <SurfaceCard className="px-2 py-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-app-border px-1 pb-3">
        {exercise ? (
          <ExerciseSummary
            className="min-w-0 flex-1"
            exercise={exercise}
            detail={previousSets.length ? `Previous: ${formatPreviousSet(previousSets[0])}` : 'No previous performance yet'}
            onOpenDetails={() => onOpenDetails()}
          />
        ) : (
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-xl font-semibold">Exercise</h3>
            <p className="mt-1 text-sm text-text-secondary">No equipment</p>
          </div>
        )}
        <div className="flex shrink-0 flex-col items-center min-[360px]:flex-row">
          <TimerIconButton
            label={`Set rest for ${exercise?.name ?? 'exercise'} (${formatRestDuration(effectiveRestSeconds)})`}
            onClick={onChangeRestSeconds}
          />
          <IconButton className="bg-surface-blue text-accent-blue" aria-label={`Add set to ${exercise?.name ?? 'exercise'}`} onClick={onAddSet}>
            <Plus className="h-4 w-4" aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      <div className="workout-set-grid mb-2 text-[11px] font-medium uppercase tracking-wide text-text-muted">
        <span>Set</span>
        <span>Previous</span>
        <span>Weight</span>
        <span>Reps</span>
        <span>Done</span>
      </div>

      <div className="space-y-1">
        {sets.map((set, index) => (
          <SetRow
            key={set.id}
            set={set}
            displayOrder={index + 1}
            previousSet={previousSets[index] ?? null}
            onUpdateSet={onUpdateSet}
            onDeleteSet={onDeleteSet}
            onCompleteSet={() => onStartRestTimer(effectiveRestSeconds)}
          />
        ))}
      </div>

      <div className="mt-3 flex px-1">
        <SecondaryButton className="min-h-11 flex-1 py-2 text-accent-blue" onClick={onAddSet}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Set
        </SecondaryButton>
      </div>
    </SurfaceCard>
  )
}
