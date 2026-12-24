// A logged set. Preserve zeroes and distinguish a missing measurement from zero.
import type { WorkoutSet } from '../../lib/types'

export function ExerciseHistorySet({ set, number }: { set: WorkoutSet; number: number }) {
  return (
    <tr>
      <th scope="row" className="px-3 py-2 text-left font-normal text-text-secondary">{number}</th>
      <td className="px-1 text-center font-medium">{set.weight === null ? '—' : `${set.weight} lb`}</td>
      <td className="px-3 text-right font-medium">{set.reps ?? '—'}</td>
    </tr>
  )
}
