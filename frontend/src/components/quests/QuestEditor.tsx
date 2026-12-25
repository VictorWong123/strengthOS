// Actions send only constrained choices. Postgres validates eligibility and calculates all points.
import { useState } from 'react'
import { goalLabel, type Goal, type QuestChange } from '../../lib/quests'
import { Field, Input, PrimaryButton, Select } from '../ui'
import { Points } from './Points'
import { QuestExercisePicker } from './QuestExercisePicker'

export type EditorProps = {
  goal: Goal
  saving: boolean
  submit: (action: QuestChange['action'], value: string) => Promise<void>
}

export function QuestEditor({ goal, swap, saving, submit }: EditorProps & { swap: boolean }) {
  const [selection, setSelection] = useState('')
  const [day, setDay] = useState('')
  const days = goal.metric === 'target_days'
  if (swap || goal.metric === 'choice') {
    return (
      <div className="space-y-4">
        <p className="text-sm text-text-secondary">
          {swap ? `Replace “${goalLabel(goal)}” and use your free swap.` : 'Pick one for this month. This won’t use your free swap.'}
        </p>
        <fieldset disabled={saving} className="divide-y divide-app-border">
          <legend className="sr-only">Available quests</legend>
          {goal.options?.map((option) => (
            <label key={option.metric} className="flex cursor-pointer items-center gap-3 py-4">
              <input type="radio" name="quest" checked={selection === option.metric}
                onChange={() => setSelection(option.metric)} className="size-4 shrink-0 accent-accent-blue" />
              <span className="flex-1 text-[15px]">{option.label}</span>
              <Points value={option.points} reward />
            </label>
          ))}
        </fieldset>
        <PrimaryButton className="w-full" disabled={!selection || saving}
          onClick={() => void submit(swap ? 'swap' : 'pick', selection)}>
          {saving ? 'Saving…' : swap ? 'Confirm swap' : 'Choose quest'}
        </PrimaryButton>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h3 className="font-semibold">{goalLabel(goal)}</h3>
      {goal.needsTarget ? (
        <>
          <Field label={days ? 'Training days this month' : 'Workout minutes this month'}>
            <Select disabled={saving} value={selection} onChange={(e) => setSelection(e.target.value)}>
              <option value="">Choose a target</option>
              {(days ? [4, 6, 8, 9, 10, 12] : [60, 90, 120, 150, 180, 240, 300, 360]).map((n) => (
                <option key={n} value={n}>{n} {days ? 'days' : 'minutes'}</option>
              ))}
            </Select>
          </Field>
          <p className="text-sm text-text-secondary">Your target stays fixed until the monthly reset. Workouts already logged this month count.</p>
          <PrimaryButton className="w-full" disabled={saving || !selection} onClick={() => void submit('target', selection)}>Set goal</PrimaryButton>
        </>
      ) : goal.metric === 'planned' ? (
        <>
          {goal.scheduled?.length ? <p className="text-sm text-text-secondary">Planned for {goal.scheduled.join(', ')}</p> : null}
          {goal.firstDay && goal.lastDay && goal.firstDay <= goal.lastDay ? (
            <>
              <Field label="Next workout">
                <Input type="date" min={goal.firstDay} max={goal.lastDay} value={day} onChange={(e) => setDay(e.target.value)} />
              </Field>
              <p className="text-sm text-text-secondary">Start and finish a workout on a planned day. You can add another day if plans change.</p>
              <PrimaryButton className="w-full" disabled={saving || day < goal.firstDay || day > goal.lastDay || goal.scheduled?.includes(day)}
                onClick={() => void submit('plan', day)}>Plan workout</PrimaryButton>
            </>
          ) : <p className="text-sm text-text-secondary">{goal.firstDay ? 'There are no more eligible days this week.' : 'Finish your first workout this week, then plan another day.'}</p>}
        </>
      ) : <QuestExercisePicker goal={goal} saving={saving} submit={submit} />}
    </div>
  )
}
