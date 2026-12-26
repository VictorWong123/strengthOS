// Displays and edits weight and reps for one completed-workout set.
import { Pencil } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { WorkoutSet } from '../../lib/types'
import { formatWorkoutSet } from '../../lib/workoutSummary'
import { parseWorkoutSetNumber } from '../../lib/workoutSetNumbers'
import { Input, PrimaryButton, SecondaryButton } from '../ui'

type WorkoutSetPatch = Partial<Pick<WorkoutSet, 'weight' | 'reps'>>

export function WorkoutSetRow({
  set,
  displayOrder,
  onUpdate,
}: {
  set: WorkoutSet
  displayOrder: number
  onUpdate: (set: WorkoutSet, patch: WorkoutSetPatch) => Promise<string | null>
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [weightDraft, setWeightDraft] = useState(formatDraft(set.weight))
  const [repsDraft, setRepsDraft] = useState(formatDraft(set.reps))
  const [editError, setEditError] = useState<string | null>(null)

  function startEditing() {
    setWeightDraft(formatDraft(set.weight))
    setRepsDraft(formatDraft(set.reps))
    setEditError(null)
    setIsEditing(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving) return

    const weight = parseWorkoutSetNumber(weightDraft, 'weight')
    const reps = parseWorkoutSetNumber(repsDraft, 'reps')
    const validationError = weight.error ?? reps.error
    if (validationError) return setEditError(validationError)

    setIsSaving(true)
    setEditError(null)
    try {
      const error = await onUpdate(set, { weight: weight.value, reps: reps.value })
      if (error) return setEditError(error)
      setIsEditing(false)
    } catch {
      setEditError('Set could not be updated. Try again.')
    } finally {
      setIsSaving(false)
    }
  }

  if (!isEditing) {
    return (
      <div className="grid grid-cols-[48px_1fr_auto] items-center gap-2 text-sm">
        <span className="text-text-muted">Set {displayOrder}</span>
        <span className="text-text-secondary">{formatWorkoutSet(set)}</span>
        <button
          type="button"
          className="touch-target inline-flex items-center gap-1 px-2 text-sm font-medium text-accent-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
          onClick={startEditing}
          aria-label={`Edit set ${displayOrder}`}
        >
          <Pencil size={16} aria-hidden="true" />
          Edit
        </button>
      </div>
    )
  }

  return (
    <form className="rounded-card border border-app-border bg-surface-input p-3" onSubmit={(event) => void save(event)}>
      <p className="mb-2 text-sm font-medium text-text-secondary">Set {displayOrder}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-text-muted">
          Weight (lb)
          <Input
            className="mt-1 py-2"
            inputMode="decimal"
            value={weightDraft}
            disabled={isSaving}
            onChange={(event) => setWeightDraft(event.target.value)}
          />
        </label>
        <label className="text-xs text-text-muted">
          Reps
          <Input
            className="mt-1 py-2"
            inputMode="numeric"
            value={repsDraft}
            disabled={isSaving}
            onChange={(event) => setRepsDraft(event.target.value)}
          />
        </label>
      </div>
      {editError ? <p role="alert" className="mt-2 text-sm text-accent-danger">{editError}</p> : null}
      <div className="mt-3 flex gap-2">
        <SecondaryButton className="min-h-11 flex-1 py-2 text-sm" disabled={isSaving} onClick={() => setIsEditing(false)}>
          Cancel
        </SecondaryButton>
        <PrimaryButton className="min-h-11 flex-1 py-2 text-sm" type="submit" disabled={isSaving}>
          {isSaving ? 'Saving…' : 'Save'}
        </PrimaryButton>
      </div>
    </form>
  )
}

function formatDraft(value: number | null) {
  return value?.toString() ?? ''
}
