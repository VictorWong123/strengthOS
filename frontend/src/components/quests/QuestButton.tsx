// Offer a quick progress check on Home and the full list in one sheet.
import { ChevronRight, Trophy } from 'lucide-react'
import { questSummary, reviewQuest, type QuestState } from '../../lib/quests'
import { BottomSheet, PrimaryButton } from '../ui'
import { GoalProgress } from './GoalProgress'

type QuestButtonProps = {
  state: QuestState
  open: boolean
  setOpen: (open: boolean) => void
}

export function QuestButton({ state, open, setOpen }: QuestButtonProps) {
  const { completed, total, hint } = questSummary(state)
  const review = reviewQuest(state)

  return (
    <>
      <PrimaryButton
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="w-full justify-start gap-2 px-3 text-left shadow-card min-[375px]:gap-3 min-[375px]:px-4"
      >
        <Trophy size={24} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Quests</span>
          <span className="block text-[11px] font-medium min-[375px]:text-xs">{hint}</span>
        </span>
        <span className="rounded-full bg-white/20 px-2.5 py-1 text-sm font-semibold tabular-nums">
          {completed}/{total}
        </span>
        <ChevronRight className="hidden min-[360px]:block" size={18} aria-hidden="true" />
      </PrimaryButton>
      <BottomSheet open={open} title="Quests" description={`${completed} of ${total} complete`} onClose={() => setOpen(false)}>
        <div className="space-y-3">
          <GoalProgress cadence="weekly" period={state.weekly} timezone={state.timezone} />
          <GoalProgress cadence="monthly" period={state.monthly} timezone={state.timezone} />
          <p className="text-center text-sm text-text-secondary">
            {review && !review.goal.earned
              ? 'Open a workout in Recent Workouts to review it.'
              : 'Progress updates when you finish a workout.'}
          </p>
        </div>
      </BottomSheet>
    </>
  )
}
