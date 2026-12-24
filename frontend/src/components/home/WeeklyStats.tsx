// This week's completed workouts and weighted lifts.
import { formatNumber } from '../../lib/formatters'
import type { WeeklySummary } from '../../lib/workoutSummary'
import { MetricCard } from '../ui'

export function WeeklyStats({ summary }: { summary: WeeklySummary }) {
  return (
    <section className="py-2">
      <h2 className="text-xl font-semibold tracking-tight">This week</h2>
      <div className="mt-3 grid grid-cols-[1fr_1fr_1.2fr] gap-3">
        <MetricCard label="Workouts" value={String(summary.workoutCount)} valueClassName="text-2xl" />
        <MetricCard label="Exercises" value={String(summary.exercisesCompleted)} valueClassName="text-2xl" />
        <MetricCard label="Pounds lifted" value={formatNumber(summary.poundsLifted)} valueClassName="text-2xl" />
      </div>
      {summary.heaviestExercise && (
        <div className="mt-3 flex items-baseline justify-between gap-3 text-sm">
          <span className="shrink-0 text-text-secondary">Heaviest lift</span>
          <span className="break-words text-right font-medium">{summary.heaviestExercise}</span>
        </div>
      )}
    </section>
  )
}
