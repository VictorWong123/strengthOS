// Acknowledge the workout without interrupting the normal return to Workout.
import { CircleCheck, Trophy } from 'lucide-react'
import { nextGoal, type QuestState } from '../../lib/quests'
import { TextButton, cn } from '../ui'
import { Points } from './Points'

export function QuestReceipt({ state, onView }: { state: QuestState; onView: () => void }) {
  const weekly = nextGoal(state.weekly)
  const monthly = nextGoal(state.monthly)
  const rewards = state.weekly.newGoals + state.monthly.newGoals
  const rewarded = rewards > 0
  const title = rewards > 1 ? `${rewards} quests complete!`
    : state.weekly.newGoals ? 'Weekly quest complete!' : 'Monthly quest complete!'
  const Icon = rewarded ? Trophy : CircleCheck
  return (
    <div role="status" className={cn('flex items-center gap-3 rounded-card p-3', rewarded ? 'bg-surface-warning' : 'bg-surface-success')}>
      <Icon size={26} className={cn('shrink-0', rewarded ? 'text-accent-warning motion-safe:animate-[quest-pop_500ms_ease-out]' : 'text-accent-done')} aria-hidden="true" />
      <div className="flex-1">
        <p className="font-semibold">{rewarded ? title : 'Workout saved'}</p>
        {rewarded ? (
          <span className="inline-flex items-center gap-1 text-sm font-medium text-accent-warning">
            <Points value={state.newPoints} reward /> <span aria-hidden="true">pts earned</span>
          </span>
        ) : (
          <p className="text-sm text-text-secondary">
            {weekly ? `${state.weekly.workouts} of ${weekly.target} workouts this week`
              : monthly ? `${state.monthly.workouts} of ${monthly.target} workouts this month`
              : 'All quests complete!'}
          </p>
        )}
      </div>
      <TextButton onClick={onView}>View quests</TextButton>
    </div>
  )
}
