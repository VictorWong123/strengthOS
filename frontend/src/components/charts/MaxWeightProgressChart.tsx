import { TrendChart } from './TrendChart'
import type { ExerciseSession } from './types'

export function MaxWeightProgressChart({ sessions }: { sessions: ExerciseSession[] }) {
  return (
    <TrendChart
      title="Max weight"
      unit="lb"
      data={sessions.map((session) => ({ id: session.id, label: session.label, value: session.maxWeight }))}
      tone="green"
    />
  )
}
