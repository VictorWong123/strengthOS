// Show the next goal and a single progress count on the home screen.
import { ChevronRight } from 'lucide-react'
import { questSummary, type QuestState, type ReviewLinks } from '../../lib/quests'
import { SecondaryButton } from '../ui'
import { QuestSheet } from './QuestSheet'
import type { Quests } from './useQuests'

type QuestButtonProps = {
  state: QuestState
  onChange: Quests['changeQuest']
  open: boolean
  setOpen: (open: boolean) => void
  reviewLinks: ReviewLinks
}

export function QuestButton({ state, onChange, open, setOpen, reviewLinks }: QuestButtonProps) {
  const { completed, total, hint } = questSummary(state, reviewLinks)

  return (
    <>
      <SecondaryButton
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Quests, ${completed} of ${total} complete. ${hint}`}
        onClick={() => setOpen(true)}
        className="w-full justify-start gap-3 rounded-card bg-surface-blue px-4 py-3 text-left"
      >
        <span aria-hidden="true" className="relative grid size-12 shrink-0 place-items-center text-[13px] font-semibold tabular-nums">
          <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90 fill-none" strokeWidth="4">
            <circle cx="24" cy="24" r="21" className="stroke-accent-blue/15" />
            <circle cx="24" cy="24" r="21" pathLength="100" className="stroke-accent-blue" strokeLinecap="round"
              strokeDasharray={`${100 * completed / total} 100`} visibility={completed ? 'visible' : 'hidden'} />
          </svg>
          {completed}/{total}
        </span>
        <span className="min-w-0 flex-1">
          <span className="item-title block">Quests</span>
          <span className="block text-sm font-normal text-text-secondary">{hint}</span>
        </span>
        <ChevronRight className="shrink-0 text-accent-blue" size={20} aria-hidden="true" />
      </SecondaryButton>
      {open && (
        <QuestSheet
          state={state}
          summary={`${completed} of ${total} complete`}
          onClose={() => setOpen(false)}
          onChange={onChange}
          reviewLinks={reviewLinks}
        />
      )}
    </>
  )
}
