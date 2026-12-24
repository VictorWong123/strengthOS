// Offer a quick progress check on Home and all four milestones in one sheet.
import { ChevronRight, Trophy } from 'lucide-react'
import { questSummary, type QuestState } from '../../lib/quests'
import { BottomSheet, PrimaryButton } from '../ui'
import { GoalProgress } from './GoalProgress'

type QuestButtonProps = {
  state: QuestState
  open: boolean
  setOpen: (open: boolean) => void
}

export function QuestButton({ state, open, setOpen }: QuestButtonProps) {
  const { completed, total, remaining } = questSummary(state)
  const hint = remaining === null
    ? 'All quests complete!'
    : `${remaining} workout${remaining === 1 ? '' : 's'} to your next reward`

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
        <div className="space-y-4">
          <GoalProgress cadence="weekly" period={state.weekly} timezone={state.timezone} />
          <GoalProgress cadence="monthly" period={state.monthly} timezone={state.timezone} />
          <p className="text-center text-sm text-text-secondary">Each workout counts toward both sets of quests.</p>
        </div>
      </BottomSheet>
    </>
  )
}
