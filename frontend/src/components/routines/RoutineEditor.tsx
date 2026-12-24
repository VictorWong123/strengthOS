// Shared form for new and saved routines, including validation and focus management.
import { useId, useState, type FormEvent } from 'react'
import type { RoutineDraft } from '../../lib/routineDraft'
import { Field, FixedBottomActions, Input, PrimaryButton, SecondaryButton, Textarea, TextButton, cn } from '../ui'
import { RoutineExerciseCard, type RoutineExerciseActions } from './RoutineExerciseCard'

export type RoutineEditorProps = RoutineExerciseActions & {
  draft: RoutineDraft
  isSaving: boolean
  onNameChange: (value: string) => void
  onNotesChange: (value: string) => void
  onAddExercise: () => void
  onSave: () => void
  onCancel: () => void
}

export function RoutineEditor({
  draft: { name, notes, exercises },
  isSaving,
  onNameChange,
  onNotesChange,
  onAddExercise,
  onSave,
  onCancel,
  ...exerciseActions
}: RoutineEditorProps) {
  const nameErrorId = useId()
  const [submitted, setSubmitted] = useState(false)
  const hasName = Boolean(name.trim())
  const hasExercises = exercises.length > 0
  const missingName = submitted && !hasName
  const missingExercises = submitted && !hasExercises

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving) return
    setSubmitted(true)
    if (!hasName || !hasExercises) {
      const field = event.currentTarget.elements.namedItem(!hasName ? 'routineName' : 'addExercise')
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
        {hasExercises ? (
          exercises.map((item, index) => (
            <RoutineExerciseCard
              key={item.id}
              item={item}
              index={index}
              isLast={index === exercises.length - 1}
              {...exerciseActions}
            />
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
