import { memo, useEffect, useState } from 'react'
import type { WorkoutSet } from '../../lib/types'
import { Input, cn } from '../ui'
import { SwipeToDeleteSet } from './SwipeToDeleteSet'
import { formatPreviousSet } from './formatters'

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
  const [weightDraft, setWeightDraft] = useState(formatValue(set.weight))
  const [repsDraft, setRepsDraft] = useState(formatValue(set.reps))

  useEffect(() => setWeightDraft(formatValue(set.weight)), [set.weight])
  useEffect(() => setRepsDraft(formatValue(set.reps)), [set.reps])

  function commitNumber(field: 'weight' | 'reps', draft: string) {
    const currentValue = field === 'weight' ? set.weight : set.reps
    const currentDraft = formatValue(currentValue)
    const trimmed = draft.trim()

    if (trimmed === currentDraft) return
    if (!trimmed) {
      onUpdateSet(set, { [field]: null })
      return
    }

    const nextValue = Number(trimmed)
    if (!Number.isFinite(nextValue)) {
      if (field === 'weight') setWeightDraft(currentDraft)
      else setRepsDraft(currentDraft)
      return
    }

    onUpdateSet(set, { [field]: nextValue })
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
        value={weightDraft}
        placeholder="0"
        onChange={(event) => setWeightDraft(event.target.value)}
        onBlur={() => commitNumber('weight', weightDraft)}
      />
      <Input
        aria-label={`${exerciseName}, set ${displayOrder}, reps`}
        inputMode="numeric"
        className={setInputClass}
        value={repsDraft}
        placeholder="0"
        onChange={(event) => setRepsDraft(event.target.value)}
        onBlur={() => commitNumber('reps', repsDraft)}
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
