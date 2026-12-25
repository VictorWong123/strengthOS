// Acknowledge the workout without interrupting the normal return to Workout.
import { CircleCheck, Trophy } from 'lucide-react'
import { questSummary, type QuestState } from '../../lib/quests'
import { TextButton, cn } from '../ui'
import { QuestRewards } from './QuestRewards'

export function QuestReceipt({ state, onView }: { state: QuestState; onView: () => void }) {
  const { completed, total } = questSummary(state)
  const rewards = state.weekly.newGoals + state.monthly.newGoals
  const rewarded = state.newPoints > 0
  const title = rewards > 1 ? `${rewards} quests complete!`
    : state.weekly.newGoals ? 'Weekly quest complete!' : state.monthly.newGoals ? 'Monthly quest complete!' : 'Bonus earned!'
  const Icon = rewarded ? Trophy : CircleCheck
  return (
    <div role="status" className={cn('flex items-center gap-3 rounded-card p-3', rewarded ? 'bg-surface-warning' : 'bg-surface-success')}>
      <Icon size={26} className={cn('shrink-0', rewarded ? 'text-accent-warning motion-safe:animate-[quest-pop_500ms_ease-out]' : 'text-accent-done')} aria-hidden="true" />
      <div className="flex-1">
        <p className="font-semibold">{rewarded ? title : 'Workout saved'}</p>
        {rewarded ? <QuestRewards state={state} /> : (
          <p className="text-sm text-text-secondary">
            {completed === total ? 'All quests complete!' : `${completed} of ${total} quests complete`}
          </p>
        )}
      </div>
      <TextButton onClick={onView}>View quests</TextButton>
    </div>
  )
}
