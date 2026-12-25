import type { Workout } from '../../lib/types'
import { Field, Input, Textarea, TimerSettingButton } from '../ui'
import { RestTimer } from './RestTimer'
import { WorkoutTimer } from './WorkoutTimer'
import { formatRestDuration } from './formatters'
import { useBlurDraft } from './useBlurDraft'
import type { WorkoutRest } from './useWorkoutRest'

type Props = {
  workout: Workout
  rest: WorkoutRest
  workoutRestSeconds: number
  onChangeDefaultRest: () => void
  onUpdateWorkout: (workout: Workout, patch: Partial<Workout>) => void
}

export function WorkoutHeader({ workout, rest, workoutRestSeconds, onChangeDefaultRest, onUpdateWorkout }: Props) {
  const name = useBlurDraft(workout.name ?? '', (value) => onUpdateWorkout(workout, { name: value.trim() || 'Workout' }))
  const notes = useBlurDraft(workout.notes ?? '', (value) => onUpdateWorkout(workout, { notes: value.trim() || null }))

  return (
    <header className="grid gap-3">
      <div className="flex items-center justify-between gap-1">
        <WorkoutTimer startedAt={workout.started_at} />
        <TimerSettingButton
          label="Default rest"
          value={formatRestDuration(workoutRestSeconds)}
          onClick={onChangeDefaultRest}
        />
      </div>
      {rest.endAt ? <RestTimer key={rest.endAt} endAt={rest.endAt} onClear={rest.clear} /> : null}
      <section className="divide-y divide-app-border border-y border-app-border">
        <Field label="Workout name" inline>
          <Input
            className="min-h-11 min-w-0 bg-transparent px-1 py-2 text-right"
            {...name}
          />
        </Field>
        <Field label="Notes" inline>
          <Textarea
            rows={1}
            className="min-h-11 min-w-0 resize-y bg-transparent px-1 py-2 text-right [field-sizing:content]"
            {...notes}
            placeholder="Optional notes"
          />
        </Field>
      </section>
    </header>
  )
}
