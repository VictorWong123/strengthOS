// Target fields and ordering controls for one exercise in a routine draft.
import type { DraftRoutineExercise, RoutineExercisePatch } from '../../lib/routineDraft'
import { DeleteTextButton, Field, Input, SurfaceCard, TextButton } from '../ui'

export type RoutineExerciseActions = {
  onRemoveExercise: (id: string) => void
  onMoveExercise: (id: string, direction: -1 | 1) => void
  onExerciseFieldChange: (id: string, patch: RoutineExercisePatch) => void
}

type RoutineExerciseCardProps = RoutineExerciseActions & {
  item: DraftRoutineExercise
  index: number
  isLast: boolean
}

export function RoutineExerciseCard({
  item,
  index,
  isLast,
  onRemoveExercise,
  onMoveExercise,
  onExerciseFieldChange,
}: RoutineExerciseCardProps) {
  return (
    <SurfaceCard className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="mt-1 text-sm font-medium text-text-secondary">{index + 1}</span>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-lg font-semibold">{item.exercise?.name ?? 'Unknown exercise'}</h3>
          {item.exercise?.equipment ? <p className="mt-1 text-sm text-text-secondary">{item.exercise.equipment}</p> : null}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <NumberField
          label="Sets"
          value={item.target_sets === null ? '' : String(item.target_sets)}
          onChange={(value) => onExerciseFieldChange(item.id, { target_sets: value ? Number(value) : null })}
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
          decimal
          value={item.targetRpe}
          onChange={(value) => onExerciseFieldChange(item.id, { targetRpe: value })}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <div className="flex gap-1">
          <TextButton
            aria-label={`Move up ${item.exercise?.name ?? 'exercise'}`}
            onClick={() => onMoveExercise(item.id, -1)}
            disabled={index === 0}
          >
            Move up
          </TextButton>
          <TextButton
            aria-label={`Move down ${item.exercise?.name ?? 'exercise'}`}
            onClick={() => onMoveExercise(item.id, 1)}
            disabled={isLast}
          >
            Move down
          </TextButton>
        </div>
        <DeleteTextButton aria-label={`Remove exercise ${item.exercise?.name ?? ''}`} onClick={() => onRemoveExercise(item.id)}>
          Remove
        </DeleteTextButton>
      </div>
    </SurfaceCard>
  )
}

type NumberFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  decimal?: boolean
}

function NumberField({ label, value, onChange, decimal }: NumberFieldProps) {
  return (
    <Field label={label}>
      <Input
        inputMode={decimal ? 'decimal' : 'numeric'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  )
}
