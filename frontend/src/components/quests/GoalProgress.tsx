// Group each period by date. Completed rows keep their check and reward.
import { ChevronRight, CircleCheck } from 'lucide-react'
import { goalLabel, isReview, periodDates, progressCount, type Cadence, type Goal, type QuestPeriod } from '../../lib/quests'
import { cn, TextButton } from '../ui'
import { Points } from './Points'

type ProgressProps = {
  cadence: Cadence
  period: QuestPeriod
  timezone: string
  onFindWorkout?: () => void
  onEdit: (goal: Goal) => void
  onSwap?: () => void
}

export function GoalProgress({ cadence, period, timezone, onFindWorkout, onEdit, onSwap }: ProgressProps) {
  return (
    <section className="space-y-3 py-5 first:pt-1 last:pb-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h3 className="text-lg font-semibold tracking-tight">{cadence === 'weekly' ? 'This week' : 'This month'}</h3>
        <span className="text-sm text-text-secondary">{periodDates(period, timezone)}</span>
      </div>
      {period.goals.map((goal) => {
        const count = progressCount(goal)
        const label = goalLabel(goal)
        const reviewed = goal.metric === 'review_then_train' && period.reviewedWorkouts.length > 0
        const needsReview = isReview(goal) && !goal.earned && !reviewed
        const edit = goal.needsTarget || goal.exercises || goal.metric === 'planned' || goal.metric === 'choice'
        const action = goal.earned ? undefined : needsReview ? onFindWorkout : edit ? () => onEdit(goal) : undefined
        const readyToCompare = (goal.metric === 'compare' || (goal.metric === 'track' && goal.focusId))
          && goal.exercises?.some((exercise) => exercise.days >= goal.target)
        const focus = goal.exercises?.find((e) => e.id === goal.focusId)
        return (
          <div key={goal.metric} className="relative">
            <div className="flex items-center justify-between gap-2">
              {action ? (
                <button
                  type="button"
                  onClick={action}
                  className="inline-flex items-center text-left text-[15px] font-medium text-accent-blue after:absolute after:inset-x-0 after:-inset-y-1"
                >
                  {label}<ChevronRight className="shrink-0" size={16} aria-hidden="true" />
                </button>
              ) : (
                <span className={cn('inline-flex items-center gap-1.5 text-[15px]', goal.earned && 'text-accent-done')}>
                  {goal.earned ? <CircleCheck className="shrink-0" size={17} aria-hidden="true" /> : null}
                  {label}
                </span>
              )}
              {goal.points > 0 && <Points value={goal.points} reward />}
            </div>
            {readyToCompare && <p className="text-sm text-text-secondary">{goal.target} days logged. Ready to compare.</p>}
            <div className={readyToCompare || goal.earned || goal.needsTarget || goal.metric === 'choice' ? 'sr-only' : 'mt-0.5 flex items-center gap-3'}>
              <div
                role="progressbar"
                aria-label={label}
                aria-valuenow={count}
                aria-valuemax={goal.target}
                aria-valuetext={goal.earned ? 'Complete, points earned' : readyToCompare ? 'Ready to compare' : `${count} of ${goal.target}`}
                className="h-1.5 flex-1 overflow-hidden rounded-sm bg-surface-pressed"
              >
                <div
                  style={{ width: `${100 * count / goal.target}%` }}
                  className="h-full bg-accent-blue motion-safe:transition-[width] motion-safe:duration-500"
                />
              </div>
              <span className="text-xs tabular-nums text-text-secondary" aria-hidden="true">{count}/{goal.target}</span>
            </div>
            {!goal.earned && goal.alternative != null && (
              <p className="text-sm text-text-secondary">Or check off 3 sets on 4 days · {goal.alternative}/4</p>
            )}
            {needsReview && !onFindWorkout && (
              <p className="mt-1 text-sm text-text-secondary">
                {count ? 'Finish another workout to review it.' : 'Finish a workout to review it.'}
              </p>
            )}
            {!goal.earned && reviewed && <p className="text-sm text-text-secondary">Reviewed. Finish a workout on another day.</p>}
            {focus && <p className="text-sm text-text-secondary">{focus.name}</p>}
            {!!goal.scheduled?.length && <p className="text-sm text-text-secondary">Planned for {goal.scheduled.join(', ')}</p>}
          </div>
        )
      })}
      {period.completionBonus && (
        <div className="flex min-h-11 items-center justify-between gap-2 text-sm">
          <span className={cn('font-medium', period.bonusEarned ? 'text-accent-done' : 'text-text-secondary')}>
            {period.bonusEarned ? 'Bonus earned' : `Finish all ${period.goals.length}`} · +{period.completionBonus} pts
          </span>
          {onSwap ? <TextButton className="-mr-2" onClick={onSwap} aria-label={`Swap a ${cadence} quest`}>Swap quest</TextButton>
            : period.swapped && <span className="text-text-secondary">Swap used</span>}
        </div>
      )}
    </section>
  )
}
