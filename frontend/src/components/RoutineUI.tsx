import { ChevronDown, ChevronUp, Ellipsis } from 'lucide-react'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import type { Exercise, Routine, RoutineExercise } from '../lib/types'
import {
  Field,
  FixedBottomActions,
  DeleteTextButton,
  Input,
  LoadingSkeleton,
  PrimaryButton,
  SecondaryButton,
  SurfaceCard,
  Textarea,
  TextButton,
  cn,
} from './ui'

type RoutineCardProps = {
  routine: Routine
  summary: string
  disabled?: boolean
  isReordering?: boolean
  onOpen: () => void
  onStart: () => void
  onOpenMenu: () => void
}

type RoutineGroupProps = {
  title: string
  count: number
  expanded: boolean
  onToggle: () => void
  children: ReactNode
}

type RoutineEditorExercise = RoutineExercise & {
  exercise: Exercise | null
  minReps: string
  maxReps: string
  targetRpe: string
}

type RoutineEditorProps = {
  name: string
  notes: string
  exercises: RoutineEditorExercise[]
  isSaving: boolean
  onNameChange: (value: string) => void
  onNotesChange: (value: string) => void
  onAddExercise: () => void
  onSave: () => void
  onCancel: () => void
  onRemoveExercise: (id: string) => void
  onMoveExercise: (id: string, direction: -1 | 1) => void
  onExerciseFieldChange: (id: string, patch: Partial<Pick<RoutineEditorExercise, 'target_sets' | 'minReps' | 'maxReps' | 'targetRpe'>>) => void
}

export function RoutineGroup({ title, count, expanded, onToggle, children }: RoutineGroupProps) {
  const Chevron = expanded ? ChevronUp : ChevronDown
  return (
    <section>
      <h2>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="touch-target flex w-full items-center gap-2 text-left text-xl font-semibold tracking-tight"
        >
          {title}
          <span className="text-sm font-normal text-text-secondary">{count}</span>
          <Chevron size={18} className="ml-auto text-text-secondary" aria-hidden="true" />
        </button>
      </h2>
      {expanded ? children : null}
    </section>
  )
}

export function RoutineCard({ routine, summary, disabled = false, isReordering = false, onOpen, onStart, onOpenMenu }: RoutineCardProps) {
  return (
    <div className={cn(
      'flex items-center gap-2 bg-surface-card py-4',
      disabled && 'opacity-60',
      isReordering && 'rounded-card bg-surface-blue px-2 shadow-panel',
    )}>
      <button type="button" onClick={onOpen} className="touch-target min-w-0 flex-1 text-left">
        <span className="block truncate text-[17px] font-semibold">{routine.name}</span>
        <span className="mt-1 line-clamp-2 text-pretty text-sm text-text-secondary">{summary}</span>
      </button>
      <SecondaryButton
        data-routine-drag-ignore
        aria-label={`Start ${routine.name}`}
        className="min-h-11 bg-surface-blue px-4 py-2 text-sm text-accent-blue"
        disabled={disabled}
        onClick={onStart}
      >
        Start
      </SecondaryButton>
      <TextButton data-routine-drag-ignore className="-mr-2 text-text-secondary" aria-label={`Open ${routine.name} options`} onClick={onOpenMenu}>
        <Ellipsis size={21} aria-hidden="true" />
      </TextButton>
    </div>
  )
}

export function RoutineCardSkeleton() {
  return (
    <div className="flex items-center gap-4 py-4">
      <div className="min-w-0 flex-1 space-y-2">
        <LoadingSkeleton className="h-5 w-40" />
        <LoadingSkeleton className="h-4 w-2/3" />
      </div>
      <LoadingSkeleton className="h-11 w-16" />
    </div>
  )
}

export function RoutineEmptyState() {
  return <p className="pt-2 text-sm text-text-secondary">Create a routine to reuse your favorite exercises.</p>
}

export function RoutineActionList({
  onEdit,
  onDuplicate,
  onDelete,
}: {
  onEdit: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  return (
    <div className="space-y-2">
      <ActionButton label="Edit" onClick={onEdit} />
      <ActionButton label="Duplicate" onClick={onDuplicate} />
      <DeleteTextButton
        label="Delete"
        onClick={onDelete}
        className="touch-target flex w-full items-center gap-3 rounded-button bg-surface-input px-4 py-3 text-left text-base font-medium active:bg-surface-elevated"
      />
    </div>
  )
}

export function RoutineEditor({
  name,
  notes,
  exercises,
  isSaving,
  onNameChange,
  onNotesChange,
  onAddExercise,
  onSave,
  onCancel,
  onRemoveExercise,
  onMoveExercise,
  onExerciseFieldChange,
}: RoutineEditorProps) {
  const nameErrorId = useId()
  const [submitted, setSubmitted] = useState(false)
  const missingName = submitted && !name.trim()
  const missingExercises = submitted && !exercises.length

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving) return
    setSubmitted(true)
    if (!name.trim() || !exercises.length) {
      const field = event.currentTarget.elements.namedItem(!name.trim() ? 'routineName' : 'addExercise')
      if (field instanceof HTMLElement) field.focus()
      return
    }
    onSave()
  }

  return (
    <form className="space-y-5 pb-20" noValidate onSubmit={submit}>
      <section className="space-y-4">
        <div>
          <Field label="Routine name">
            <Input
              name="routineName"
              required
              placeholder="Required"
              aria-invalid={missingName}
              aria-describedby={missingName ? nameErrorId : undefined}
              value={name}
              onChange={(event) => onNameChange(event.target.value)}
            />
          </Field>
          {missingName ? <p id={nameErrorId} role="alert" className="mt-1 text-sm text-accent-danger">Enter a routine name.</p> : null}
        </div>
        <Field label="Notes">
          <Textarea
            className="min-h-20"
            placeholder="Optional notes"
            value={notes}
            onChange={(event) => onNotesChange(event.target.value)}
          />
        </Field>
      </section>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight">Exercises</h2>
          <TextButton name="addExercise" onClick={onAddExercise}>Add exercise</TextButton>
        </div>
        {exercises.length ? (
          exercises.map((item, index) => (
            <SurfaceCard key={item.id} className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="mt-1 text-sm font-medium text-text-secondary">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <h4 className="break-words text-lg font-semibold">{item.exercise?.name ?? 'Unknown exercise'}</h4>
                  {item.exercise?.equipment ? <p className="mt-1 text-sm text-text-secondary">{item.exercise.equipment}</p> : null}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <NumberField
                  label="Sets"
                  value={item.target_sets === null ? '' : String(item.target_sets)}
                  onChange={(value) =>
                    onExerciseFieldChange(item.id, { target_sets: value ? Number(value) : null })
                  }
                />
                <NumberField
                  label="Min reps"
                  value={item.minReps}
                  onChange={(value) => onExerciseFieldChange(item.id, { minReps: value })}
                />
                <NumberField
                  label="Max reps"
                  value={item.maxReps}
                  onChange={(value) => onExerciseFieldChange(item.id, { maxReps: value })}
                />
                <NumberField
                  label="RPE"
                  value={item.targetRpe}
                  onChange={(value) => onExerciseFieldChange(item.id, { targetRpe: value })}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <div className="flex gap-1">
                  <TextButton aria-label={`Move up ${item.exercise?.name ?? 'exercise'}`} onClick={() => onMoveExercise(item.id, -1)} disabled={index === 0}>
                    Move up
                  </TextButton>
                  <TextButton aria-label={`Move down ${item.exercise?.name ?? 'exercise'}`} onClick={() => onMoveExercise(item.id, 1)} disabled={index === exercises.length - 1}>
                    Move down
                  </TextButton>
                </div>
                <DeleteTextButton aria-label={`Remove exercise ${item.exercise?.name ?? ''}`} onClick={() => onRemoveExercise(item.id)}>Remove</DeleteTextButton>
              </div>
            </SurfaceCard>
          ))
        ) : (
          <p role={missingExercises ? 'alert' : undefined} className={cn('text-sm', missingExercises ? 'text-accent-danger' : 'text-text-secondary')}>
            Add at least one exercise to save this routine.
          </p>
        )}
      </div>

      <FixedBottomActions>
        <SecondaryButton className="flex-1" onClick={onCancel}>
          Cancel
        </SecondaryButton>
        <PrimaryButton className="flex-1" disabled={isSaving} type="submit">
          {isSaving ? 'Saving...' : 'Save routine'}
        </PrimaryButton>
      </FixedBottomActions>
    </form>
  )
}

function ActionButton({
  label,
  onClick,
  disabled = false,
  tone = 'default',
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  tone?: 'default' | 'danger'
}) {
  return (
    <button
      type="button"
      className={cn(
        'touch-target flex w-full items-center gap-3 rounded-button bg-surface-input px-4 py-3 text-left text-base font-medium text-text-primary transition active:bg-surface-elevated disabled:pointer-events-none disabled:opacity-40',
        tone === 'danger' && 'text-accent-danger',
      )}
      disabled={disabled}
      onClick={onClick}
    >
      <span>{label}</span>
    </button>
  )
}

function NumberField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <Field label={label}>
      <Input
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  )
}
