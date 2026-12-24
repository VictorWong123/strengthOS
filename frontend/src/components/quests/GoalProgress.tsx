// Keep earned quests in place and give each metric its own progress bar.
import { CircleCheck } from 'lucide-react'
import { goalLabel, periodDates, progressCount, type Cadence, type QuestPeriod } from '../../lib/quests'
import { cn } from '../ui'
import { Points } from './Points'

type ProgressProps = { cadence: Cadence; period: QuestPeriod; timezone: string }

export function GoalProgress({ cadence, period, timezone }: ProgressProps) {
  const weekly = cadence === 'weekly'
  return (
    <section className="space-y-3 rounded-card bg-surface-page p-3 min-[375px]:p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-1">
        <h4 className="text-base font-bold">{weekly ? 'This week' : 'This month'}</h4>
        <span className="text-sm font-medium text-text-secondary">{periodDates(period, timezone)}</span>
      </div>
      {period.goals.map((goal) => {
        const count = progressCount(goal)
        const label = goalLabel(goal)
        return (
          <div key={goal.metric} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className={cn('inline-flex items-center gap-1 text-sm font-semibold', goal.earned && 'text-accent-done')}>
                {goal.earned ? <CircleCheck className="shrink-0" size={16} aria-hidden="true" /> : null}
                {label}
              </span>
              <Points value={goal.points} reward />
            </div>
            <div className="flex items-center gap-2">
              <div
                role="progressbar"
                aria-label={label}
                aria-valuenow={count}
                aria-valuemax={goal.target}
                aria-valuetext={goal.earned ? 'Complete, points earned' : `${count} of ${goal.target}`}
                className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-surface-pressed"
              >
                <div
                  style={{ width: `${100 * count / goal.target}%` }}
                  className={cn(
                    'h-full rounded-full shadow-[inset_0_2px_0_#ffffff40] motion-safe:transition-[width] motion-safe:duration-500',
                    goal.earned ? 'bg-emerald-500' : weekly ? 'bg-accent-blue' : 'bg-violet-500',
                  )}
                />
                {goal.target <= 8 && Array.from({ length: goal.target - 1 }, (_, i) => (
                  <div key={i} className="absolute inset-y-0 w-0.5 bg-white/75" style={{ left: `${100 * (i + 1) / goal.target}%` }} />
                ))}
              </div>
              <span className="text-xs font-medium tabular-nums text-text-secondary" aria-hidden="true">{count}/{goal.target}</span>
            </div>
          </div>
        )
      })}
    </section>
  )
}
