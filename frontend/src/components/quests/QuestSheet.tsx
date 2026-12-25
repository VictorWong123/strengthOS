// Use a single sheet for the board and its controls so back always returns to the current draw.
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { cadences, goalLabel, type Cadence, type Goal, type QuestChange, type QuestState, type ReviewLinks } from '../../lib/quests'
import { BottomSheet, TextButton } from '../ui'
import { GoalProgress } from './GoalProgress'
import { QuestEditor } from './QuestEditor'
import type { Quests } from './useQuests'

type Screen = { cadence: Cadence; period: string; metric?: string; swap: boolean }
type Props = {
  state: QuestState
  summary: string
  onClose: () => void
  onChange: Quests['changeQuest']
  reviewLinks: ReviewLinks
}

export function QuestSheet({ state, summary, onClose, onChange, reviewLinks }: Props) {
  const [screen, setScreen] = useState<Screen>()
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState(false)
  const content = useRef<HTMLDivElement>(null)
  const current = screen && state[screen.cadence]
  const goal = current?.goals.find((item) => item.metric === screen?.metric)
  const editing = screen && current?.period === screen.period && (!screen.metric || (goal && !goal.earned))

  useEffect(() => {
    if (!screen) return
    content.current?.parentElement?.scrollTo(0, 0)
    content.current?.focus()
  }, [screen])

  function open(cadence: Cadence, item?: Goal, swap = false) {
    const period = state[cadence].period
    if (!period) return
    setError(false)
    setScreen({ cadence, period, metric: item?.metric, swap })
  }

  async function submit(action: QuestChange['action'], value: string) {
    if (!screen || !goal || saving) return
    setSaving(true)
    setError(false)
    try {
      const { cadence, period } = screen
      if (await onChange({ cadence, period, metric: goal.metric, action, value })) setScreen(undefined)
      else setError(true)
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }

  const title = !editing ? 'Quests' : screen.swap ? 'Swap a quest'
    : goal?.metric === 'choice' ? 'Choose a monthly quest' : 'Quest details'
  return (
    <BottomSheet open title={title} description={editing ? undefined : summary} onClose={onClose}>
      <div ref={content} tabIndex={-1} className="outline-none">
        {error && <p role="alert" className="mb-3 text-sm text-accent-danger">Couldn’t save this change. Check the current quests and try again.</p>}
        {editing && current ? (
          <>
            <TextButton className="-ml-2 mb-2 gap-1" disabled={saving} onClick={() => { setError(false); setScreen(undefined) }}>
              <ArrowLeft size={16} /> All quests
            </TextButton>
            {goal ? (
              <QuestEditor key={goal.metric} goal={goal} swap={screen.swap} saving={saving} submit={submit} />
            ) : (
              <div className="divide-y divide-app-border">
                <p className="pb-3 text-sm text-text-secondary">Choose one unfinished quest to replace. You get one free swap this {screen.cadence === 'weekly' ? 'week' : 'month'}.</p>
                {current.goals.filter(canSwap).map((item) => (
                  <button key={item.metric} type="button" className="flex w-full items-center justify-between gap-3 py-4 text-left"
                    onClick={() => open(screen.cadence, item, true)}>
                    {goalLabel(item)}<ChevronRight size={18} className="shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="divide-y divide-app-border">
            {cadences.map((cadence) => (
              <GoalProgress key={cadence} cadence={cadence} period={state[cadence]} timezone={state.timezone}
                onFindWorkout={reviewLinks[cadence]} onEdit={(item) => open(cadence, item)}
                onSwap={state[cadence].goals.some(canSwap) ? () => open(cadence, undefined, true) : undefined} />
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  )
}

function canSwap(item: Goal) {
  return !item.earned && item.metric !== 'choice' && Boolean(item.options?.length)
}
