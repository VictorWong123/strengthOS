// Each milestone stays in place when earned, so progress never jumps backwards.
import { CircleCheck } from 'lucide-react'
import { periodDates, progressCount, type Cadence, type QuestPeriod } from '../../lib/quests'
import { cn } from '../ui'
import { Points } from './Points'

type ProgressProps = { cadence: Cadence; period: QuestPeriod; timezone: string }

export function GoalProgress({ cadence, period, timezone }: ProgressProps) {
  const weekly = cadence === 'weekly'
  return (
    <section className="space-y-4 rounded-card bg-surface-page p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-1">
        <h4 className="text-base font-bold">{weekly ? 'This week' : 'This month'}</h4>
        <span className="text-sm font-medium text-text-secondary">{periodDates(period, timezone)}</span>
      </div>
      {period.goals.map((goal) => {
        const count = progressCount(period, goal)
        return (
          <div key={goal.target} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-x-1">
              <span className={cn('inline-flex items-center gap-1 text-sm font-semibold', goal.earned && 'text-accent-done')}>
                {goal.earned ? <><CircleCheck size={16} />{goal.target} workouts</> : `${count} of ${goal.target} workouts`}
              </span>
              <Points value={goal.points} reward />
            </div>
            <div
              role="progressbar"
              aria-label={`${goal.target} ${cadence} workouts for ${goal.points} points`}
              aria-valuenow={count}
              aria-valuemax={goal.target}
              aria-valuetext={goal.earned ? 'Complete, points earned' : `${count} of ${goal.target} workouts`}
              className="relative h-3 overflow-hidden rounded-full bg-surface-pressed"
            >
              <div
                style={{ width: `${100 * count / goal.target}%` }}
                className={cn(
                  'h-full rounded-full shadow-[inset_0_2px_0_#ffffff40] motion-safe:transition-[width] motion-safe:duration-500',
                  goal.earned ? 'bg-emerald-500' : weekly ? 'bg-accent-blue' : 'bg-violet-500',
                )}
              />
              {Array.from({ length: goal.target - 1 }, (_, i) => (
                <div key={i} className="absolute inset-y-0 w-0.5 bg-white/75" style={{ left: `${100 * (i + 1) / goal.target}%` }} />
              ))}
            </div>
          </div>
        )
      })}
    </section>
  )
}
