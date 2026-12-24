import { useEffect, useState } from 'react'
import type { Workout } from '../../lib/types'
import { Field, Input, Textarea, TimerSettingButton } from '../ui'
import { RestTimer } from './RestTimer'
import { WorkoutTimer } from './WorkoutTimer'
import { formatRestDuration } from './formatters'
import type { WorkoutRest } from './useWorkoutRest'

type Props = {
  workout: Workout
  rest: WorkoutRest
  workoutRestSeconds: number
  onChangeDefaultRest: () => void
  onUpdateWorkout: (workout: Workout, patch: Partial<Workout>) => void
}

export function WorkoutHeader({ workout, rest, workoutRestSeconds, onChangeDefaultRest, onUpdateWorkout }: Props) {
  const [nameDraft, setNameDraft] = useState(workout.name ?? '')
  const [notesDraft, setNotesDraft] = useState(workout.notes ?? '')

  useEffect(() => {
    setNameDraft(workout.name ?? '')
    setNotesDraft(workout.notes ?? '')
  }, [workout.id, workout.name, workout.notes])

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
            value={nameDraft}
            onChange={(event) => setNameDraft(event.target.value)}
            onBlur={() => {
              if (nameDraft !== workout.name) onUpdateWorkout(workout, { name: nameDraft.trim() || 'Workout' })
            }}
          />
        </Field>
        <Field label="Notes" inline>
          <Textarea
            rows={1}
            className="min-h-11 min-w-0 resize-y bg-transparent px-1 py-2 text-right [field-sizing:content]"
            value={notesDraft}
            placeholder="Optional notes"
            onChange={(event) => setNotesDraft(event.target.value)}
            onBlur={() => {
              if (notesDraft !== (workout.notes ?? '')) onUpdateWorkout(workout, { notes: notesDraft.trim() || null })
            }}
          />
        </Field>
      </section>
    </header>
  )
}
