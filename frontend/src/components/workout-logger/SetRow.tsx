import { memo, useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import type { WorkoutSet } from '../../lib/types'
import { DeleteIconButton, Input, cn } from '../ui'
import { formatPreviousSet } from './formatters'

const setInputClass = 'min-h-11 min-w-0 rounded-lg bg-surface-input/60 px-0 py-2 text-center focus:bg-surface-card'

export const SetRow = memo(function SetRow({
  set,
  displayOrder,
  previousSet,
  onUpdateSet,
  onDeleteSet,
  onCompleteSet,
}: {
  set: WorkoutSet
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

  function toggleCompleted() {
    const isCompleting = !set.is_completed
    onUpdateSet(set, {
      is_completed: isCompleting,
      completed_at: isCompleting ? new Date().toISOString() : null,
    })
    if (isCompleting) onCompleteSet()
  }

  return (
    <div className="workout-set-grid">
      <div className="rounded-md bg-surface-input py-0.5 text-sm text-text-secondary">{displayOrder}</div>
      <button
        type="button"
        className="min-h-11 min-w-0 rounded-lg text-xs text-text-secondary active:bg-surface-blue focus-visible:outline-accent-blue"
        onClick={() => {
          if (!previousSet) return
          if (previousSet.weight !== null) {
            setWeightDraft(formatValue(previousSet.weight))
            onUpdateSet(set, { weight: previousSet.weight })
          }
          if (previousSet.reps !== null) {
            setRepsDraft(formatValue(previousSet.reps))
            onUpdateSet(set, { reps: previousSet.reps })
          }
        }}
      >
        {previousSet ? formatPreviousSet(previousSet) : '--'}
      </button>
      <Input
        inputMode="decimal"
        className={setInputClass}
        value={weightDraft}
        placeholder="0"
        onChange={(event) => setWeightDraft(event.target.value)}
        onBlur={() => commitNumber('weight', weightDraft)}
      />
      <Input
        inputMode="numeric"
        className={setInputClass}
        value={repsDraft}
        placeholder="0"
        onChange={(event) => setRepsDraft(event.target.value)}
        onBlur={() => commitNumber('reps', repsDraft)}
      />
      <button
        type="button"
        className="touch-target grid place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
        onClick={toggleCompleted}
        aria-label={set.is_completed ? 'Mark set incomplete' : 'Mark set complete'}
        aria-pressed={set.is_completed}
      >
        <span className={cn(
          'grid h-7 w-7 place-items-center rounded-full transition',
          set.is_completed ? 'bg-accent-blue text-white' : 'bg-surface-input ring-1 ring-inset ring-text-muted/50',
        )}>
          {set.is_completed ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
        </span>
      </button>
      <DeleteIconButton className="bg-transparent text-text-muted hover:bg-surface-danger hover:text-accent-danger" label="Delete set" onClick={() => onDeleteSet(set)} />
    </div>
  )
})

function formatValue(value: number | null): string {
  return value === null ? '' : String(value)
}
