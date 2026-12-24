export type Gender = 'male' | 'female' | null
export type Outfit = { top: 'tank' | 'tee'; bottom: 'jeans' | 'joggers' }
export type ItemId = Outfit[keyof Outfit]
export type Cadence = 'weekly' | 'monthly'
export type Goal = {
  metric: 'workouts' | 'days' | 'weeks' | 'minutes' | 'ten_minutes' | 'repeated'
    | 'sets' | 'reps' | 'exercises' | 'named' | 'notes' | 'reviewed'
  target: number
  progress: number
  points: number
  earned: boolean
}
export type QuestPeriod = { start: string; end: string; newGoals: number; reviewedWorkouts: string[]; goals: Goal[] }
export type QuestState = Outfit & Record<Cadence, QuestPeriod> & {
  gender: Gender
  timezone: string
  asOf: string
  balance: number
  newPoints: number
}

export const clothes = {
  tank: 'Tank top',
  tee: 'Cobalt tee',
  jeans: 'Basic jeans',
  joggers: 'Black joggers',
} satisfies Record<ItemId, string>

export function wornItems({ top, bottom }: Outfit) {
  return [top, bottom].map((id) => ({ id, name: clothes[id] }))
}

export function goalLabel({ metric, target }: Goal) {
  switch (metric) {
    case 'workouts': return 'Finish a workout'
    case 'days': return `Train on ${target} different days`
    case 'weeks': return `Train in ${target} different weeks`
    case 'minutes': return `Log ${target} workout minutes`
    case 'ten_minutes': return `Finish ${target} workouts of 10+ min`
    case 'repeated': return `Do the same exercise in ${target} workouts`
    case 'sets': return `Check off ${target} sets`
    case 'reps': return `Log ${target} reps`
    case 'exercises': return `Log ${target} different exercises`
    case 'named': return target === 1 ? 'Name a workout' : `Name ${target} workouts`
    case 'notes': return target === 1 ? 'Add a workout note' : `Add notes to ${target} workouts`
    case 'reviewed': return target === 1 ? 'Review a recent workout' : `Review ${target} recent workouts`
  }
}

export function reviewQuest(state: QuestState | null) {
  if (!state) return
  for (const period of [state.weekly, state.monthly]) {
    const goal = period.goals.find((goal) => goal.metric === 'reviewed')
    if (goal) return { goal, workouts: period.reviewedWorkouts }
  }
}

export function progressCount(goal: Goal) {
  return goal.earned ? goal.target : Math.min(goal.progress, goal.target)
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

export function questSummary({ weekly, monthly }: QuestState, canReview = true) {
  const goals = [...weekly.goals, ...monthly.goals]
  const remaining = goals.filter((goal) => !goal.earned)
  const next = remaining.find((goal) => canReview || goal.metric !== 'reviewed')
  return {
    completed: goals.length - remaining.length,
    total: goals.length,
    hint: next ? goalLabel(next) : remaining.length ? 'Finish a workout to review it' : 'All quests complete!',
  }
}
