// Group each period by date. Completed rows keep their check and reward.
import { ChevronRight, CircleCheck } from 'lucide-react'
import { goalLabel, periodDates, progressCount, type Cadence, type QuestPeriod } from '../../lib/quests'
import { cn } from '../ui'
import { Points } from './Points'

type ProgressProps = {
  cadence: Cadence
  period: QuestPeriod
  timezone: string
  onFindWorkout?: () => void
}

export function GoalProgress({ cadence, period, timezone, onFindWorkout }: ProgressProps) {
  return (
    <section className="space-y-3 py-5 first:pt-1 last:pb-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h3 className="text-lg font-semibold tracking-tight">{cadence === 'weekly' ? 'This week' : 'This month'}</h3>
        <span className="text-sm text-text-secondary">{periodDates(period, timezone)}</span>
      </div>
      {period.goals.map((goal) => {
        const count = progressCount(goal)
        const label = goalLabel(goal)
        const needsReview = goal.metric === 'reviewed' && !goal.earned
        return (
          <div key={goal.metric} className="relative">
            <div className="flex items-center justify-between gap-2">
              {needsReview && onFindWorkout ? (
                <button
                  type="button"
                  onClick={onFindWorkout}
                  className="inline-flex items-center text-left text-[15px] font-medium text-accent-blue after:absolute after:inset-x-0 after:-inset-y-1"
                >
                  {label}<ChevronRight size={16} aria-hidden="true" />
                </button>
              ) : (
                <span className={cn('inline-flex items-center gap-1.5 text-[15px]', goal.earned && 'text-accent-done')}>
                  {goal.earned ? <CircleCheck className="shrink-0" size={17} aria-hidden="true" /> : null}
                  {label}
                </span>
              )}
              <Points value={goal.points} reward />
            </div>
            <div className={goal.earned ? 'sr-only' : 'mt-0.5 flex items-center gap-3'}>
              <div
                role="progressbar"
                aria-label={label}
                aria-valuenow={count}
                aria-valuemax={goal.target}
                aria-valuetext={goal.earned ? 'Complete, points earned' : `${count} of ${goal.target}`}
                className="h-1.5 flex-1 overflow-hidden rounded-sm bg-surface-pressed"
              >
                <div
                  style={{ width: `${100 * count / goal.target}%` }}
                  className="h-full bg-accent-blue motion-safe:transition-[width] motion-safe:duration-500"
                />
              </div>
              <span className="text-xs tabular-nums text-text-secondary" aria-hidden="true">{count}/{goal.target}</span>
            </div>
            {needsReview && !onFindWorkout ? (
              <p className="mt-1 text-sm text-text-secondary">
                {count ? 'Finish another workout to review it.' : 'Finish a workout to review it.'}
              </p>
            ) : null}
          </div>
        )
      })}
    </section>
  )
}
