// Show the same point breakdown after a workout and for rewards collected on Home.
import type { QuestState } from '../../lib/quests'
import { Points } from './Points'

export function QuestRewards({ state }: { state: QuestState }) {
  const { weekly, monthly, achievements = [] } = state
  const bonuses = [
    { label: 'Weekly bonus', points: weekly.newBonus ?? 0 },
    { label: 'Monthly bonus', points: monthly.newBonus ?? 0 },
    ...achievements,
  ].filter((bonus) => bonus.points > 0)
  const singleBonus = bonuses.length === 1 && bonuses[0].points === state.newPoints

  return (
    <>
      {!singleBonus && bonuses.map((item) => (
        <p className="text-sm" key={item.label}>{item.label} · +{item.points} pts</p>
      ))}
      <p className="text-sm font-medium">
        {singleBonus ? `${bonuses[0].label} · ` : null}
        <Points value={state.newPoints} reward /> earned
      </p>
    </>
  )
}
