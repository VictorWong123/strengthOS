import { memo } from 'react'
import type { WorkoutSet } from '../../lib/types'
import { Input, cn } from '../ui'
import { SwipeToDeleteSet } from './SwipeToDeleteSet'
import { formatPreviousSet } from './formatters'
import { useBlurDraft } from './useBlurDraft'

const setInputClass = 'min-h-11 min-w-0 rounded-lg bg-surface-input/60 px-0 py-2 text-center focus:bg-surface-card focus:ring-inset'

export const SetRow = memo(function SetRow({
  set,
  exerciseName,
  displayOrder,
  previousSet,
  onUpdateSet,
  onDeleteSet,
  onCompleteSet,
}: {
  set: WorkoutSet
  exerciseName: string
  displayOrder: number
  previousSet: WorkoutSet | null
  onUpdateSet: (set: WorkoutSet, patch: Partial<WorkoutSet>) => void
  onDeleteSet: (set: WorkoutSet) => void
  onCompleteSet: () => void
}) {
  const weight = useBlurDraft(formatValue(set.weight), (draft) => commitNumber('weight', draft))
  const reps = useBlurDraft(formatValue(set.reps), (draft) => commitNumber('reps', draft))

  function commitNumber(field: 'weight' | 'reps', draft: string) {
    const next = draft.trim() ? Number(draft) : null
    if (next !== null && !Number.isFinite(next)) return
    if (next !== set[field]) onUpdateSet(set, { [field]: next })
  }

  function copyPreviousSet() {
    if (!previousSet) return
    const patch: Partial<WorkoutSet> = {}
    if (previousSet.weight !== null) patch.weight = previousSet.weight
    if (previousSet.reps !== null) patch.reps = previousSet.reps
    if (patch.weight !== undefined || patch.reps !== undefined) onUpdateSet(set, patch)
  }

  function toggleCompleted() {
    const isCompleting = !set.is_completed
    onUpdateSet(set, {
      is_completed: isCompleting,
      completed_at: isCompleting ? new Date().toISOString() : null,
    })
    if (isCompleting) onCompleteSet()
  }

  return (
    <SwipeToDeleteSet displayOrder={displayOrder} onDelete={() => onDeleteSet(set)}>
      <div className="rounded-md bg-surface-input py-0.5 text-sm text-text-secondary">{displayOrder}</div>
      <button
        type="button"
        className="min-h-11 min-w-0 rounded-lg text-xs text-text-secondary active:bg-surface-blue focus-visible:-outline-offset-2 focus-visible:outline-accent-blue"
        onClick={copyPreviousSet}
      >
        {previousSet ? formatPreviousSet(previousSet) : '--'}
      </button>
      <Input
        aria-label={`${exerciseName}, set ${displayOrder}, weight in pounds`}
        inputMode="decimal"
        className={setInputClass}
        {...weight}
        placeholder="0"
      />
      <Input
        aria-label={`${exerciseName}, set ${displayOrder}, reps`}
        inputMode="numeric"
        className={setInputClass}
        {...reps}
        placeholder="0"
      />
      <button
        type="button"
        className="touch-target grid place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-blue"
        onClick={toggleCompleted}
        role="switch"
        aria-label={`Set ${displayOrder} complete`}
        aria-checked={set.is_completed}
      >
        <span
          aria-hidden="true"
          className={cn(
            'flex h-6 w-10 items-center rounded-full p-0.5 motion-safe:transition-colors',
            set.is_completed ? 'bg-accent-blue' : 'bg-surface-elevated ring-1 ring-inset ring-text-muted/50',
          )}
        >
          <span className={cn(
            'h-5 w-5 rounded-full bg-surface-card shadow-sm motion-safe:transition-transform',
            set.is_completed && 'translate-x-4',
          )} />
        </span>
      </button>
    </SwipeToDeleteSet>
  )
})

function formatValue(value: number | null): string {
  return value === null ? '' : String(value)
}
