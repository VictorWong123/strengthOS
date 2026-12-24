export type Gender = 'male' | 'female' | null
export type Outfit = { top: 'tank' | 'tee'; bottom: 'jeans' | 'joggers' }
export type ItemId = Outfit[keyof Outfit]
export type Cadence = 'weekly' | 'monthly'
export type Goal = { target: number; points: number; earned: boolean }
export type QuestPeriod = { start: string; end: string; workouts: number; newGoals: number; goals: Goal[] }
export type QuestState = Outfit & Record<Cadence, QuestPeriod> & {
  gender: Gender
  timezone: string
  asOf: string
  balance: number
  newPoints: number
  owned: ItemId[]
  catalog: Record<ItemId, { slot: keyof Outfit; price: number }>
}

export const clothes = {
  tank: 'Tank top',
  tee: 'Cobalt tee',
  jeans: 'Basic jeans',
  joggers: 'Black joggers',
} satisfies Record<ItemId, string>

export function nextGoal(period: QuestPeriod) {
  return period.goals.find((goal) => !goal.earned)
}

export function progressCount(period: QuestPeriod, goal: Goal) {
  return goal.earned ? goal.target : Math.min(period.workouts, goal.target)
}

export function periodDates(period: QuestPeriod, timeZone: string) {
  try {
    const dates = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone })
    const start = new Date(period.start)
    const end = new Date(Date.parse(period.end) - 1)
    return dates.formatRange?.(start, end) ?? `${dates.format(start)} – ${dates.format(end)}`
  } catch {
    // An older device may not yet recognize the account's time zone.
    return ''
  }
}

export function nextReset(state: QuestState) {
  return Math.min(Date.parse(state.weekly.end), Date.parse(state.monthly.end))
}

export function tryOn({ top, bottom }: Outfit, item: ItemId): Outfit {
  return item === 'tank' || item === 'tee' ? { top: item, bottom } : { top, bottom: item }
}

export function questSummary({ weekly, monthly }: QuestState) {
  const goals = [...weekly.goals, ...monthly.goals]
  const remaining = [weekly, monthly].flatMap((period) => {
    const next = nextGoal(period)
    return next ? [next.target - period.workouts] : []
  })
  return {
    completed: goals.filter((goal) => goal.earned).length,
    total: goals.length,
    remaining: remaining.length ? Math.min(...remaining) : null,
  }
}
