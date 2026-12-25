// Report the result separately for each quest that this review could advance.
import { reviewQuest, type Cadence, type QuestState } from '../../lib/quests'
import { Points } from './Points'

type Props = { state: QuestState; periods: Cadence[]; workoutId: string }

export function ReviewProgress({ state, periods, workoutId }: Props) {
  return periods.map((period) => {
    const review = reviewQuest(state, period)
    if (!review?.workouts.includes(workoutId)) return null
    const { goal } = review
    const weekly = period === 'weekly'
    const unit = weekly && !state.weekly.legacy ? 'training days' : 'workouts'
    return (
      <div key={period} role="status" className="mb-3 rounded-card bg-surface-success p-3 text-sm font-semibold text-accent-done">
        {weekly ? 'Weekly' : 'Monthly'} · {goal.earned ? (
          <>Review quest complete! <Points value={goal.points} reward /></>
        ) : goal.metric === 'review_then_train' ? 'Reviewed. Train on another day to finish.'
          : `${goal.progress} of ${goal.target} ${unit} reviewed`}
      </div>
    )
  })
}
