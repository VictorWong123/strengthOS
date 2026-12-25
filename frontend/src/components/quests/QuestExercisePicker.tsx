// Offer movements from completed workouts only. Show both sessions before crediting a comparison.
import { useState } from 'react'
import { Field, PrimaryButton, Select } from '../ui'
import type { EditorProps } from './QuestEditor'

export function QuestExercisePicker({ goal, saving, submit }: EditorProps) {
  const [selection, setSelection] = useState('')
  const choices = goal.exercises ?? []
  const item = choices.find((e) => e.id === (goal.focusId ?? selection))
  const choosing = goal.metric !== 'compare' && !goal.focusId
  if (!choices.length) return <p>Finish a workout with a checked set to see exercises here.</p>
  return (
    <>
      {goal.focusId ? <p>{item?.name}</p> : (
        <Field label="Exercise">
          <Select disabled={saving} value={selection} onChange={(e) => setSelection(e.target.value)}>
            <option value="">Select an exercise</option>
            {choices.map((exercise) => (
              <option key={exercise.id} value={exercise.id}>{exercise.name} · {exercise.days}/{goal.target} days</option>
            ))}
          </Select>
        </Field>
      )}
      {item && (
        <p className="text-sm text-text-secondary">
          {item.days} of {goal.target} training days logged.
          {item.days < goal.target && ' Return to this exercise on another day.'}
        </p>
      )}
      {choosing ? (
        <PrimaryButton className="w-full" disabled={!item || saving} onClick={() => void submit('focus', selection)}>
          Choose exercise
        </PrimaryButton>
      ) : item && item.days >= goal.target && goal.metric !== 'focus' ? (
        <>
          <table className="w-full text-right text-sm tabular-nums">
            <thead><tr><th className="text-left">Workout</th><th>Total reps</th><th>Top weight</th></tr></thead>
            <tbody>
              <tr><td className="py-2 text-left">First</td><td>{item.firstReps}</td><td>{item.firstLoad ? `${item.firstLoad} lb` : '—'}</td></tr>
              <tr><td className="text-left">Latest</td><td>{item.latestReps}</td><td>{item.latestLoad ? `${item.latestLoad} lb` : '—'}</td></tr>
            </tbody>
          </table>
          <PrimaryButton className="w-full" disabled={saving} onClick={() => void submit('compare', item.id)}>Finish comparison</PrimaryButton>
        </>
      ) : null}
    </>
  )
}
