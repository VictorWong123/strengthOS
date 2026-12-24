// One dated workout. The time distinguishes separate sessions on the same day.
import type { ExerciseHistorySession } from '../../lib/exerciseHistory'
import { ExerciseHistorySet } from './ExerciseHistorySet'

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

export function ExerciseHistoryWorkout({ session }: { session: ExerciseHistorySession }) {
  const date = new Date(session.completedAt)
  return (
    <table className="w-full table-fixed text-sm tabular-nums">
      <caption className="rounded-t-button bg-surface-input px-3 py-2 text-left">
        <time dateTime={session.completedAt} className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="font-semibold">{dateFormat.format(date)}</span>
          <span className="text-xs text-text-secondary">{timeFormat.format(date)}</span>
        </time>
        {session.name ? <span className="block break-words text-xs text-text-secondary">{session.name}</span> : null}
      </caption>
      <thead className="border-b border-app-border text-xs text-text-muted">
        <tr>
          <th scope="col" className="w-1/4 px-3 py-2 text-left font-medium">Set</th>
          <th scope="col" className="w-1/2 px-1 text-center font-medium">Weight</th>
          <th scope="col" className="w-1/4 px-3 text-right font-medium">Reps</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-app-border">
        {session.sets.map((set, index) => <ExerciseHistorySet key={set.id} set={set} number={index + 1} />)}
      </tbody>
    </table>
  )
}
