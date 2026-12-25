export type Gender = 'male' | 'female' | null
export type Outfit = { top: 'tank' | 'tee'; bottom: 'jeans' | 'joggers' }
export type ItemId = Outfit[keyof Outfit]
export type Cadence = 'weekly' | 'monthly'
export type QuestOption = { metric: string; label: string; points: number }
export type QuestExercise = {
  id: string
  name: string
  days: number
  firstReps: number
  latestReps: number
  firstLoad: number | null
  latestLoad: number | null
}
export type Goal = {
  metric: string
  label?: string
  target: number
  progress: number
  points: number
  earned: boolean
  options?: QuestOption[]
  needsTarget?: boolean
  alternative?: number | null
  firstDay?: string | null
  lastDay?: string
  scheduled?: string[]
  exercises?: QuestExercise[]
  focusId?: string | null
}
export type QuestChange = {
  cadence: Cadence
  period: string
  metric: string
  action: 'swap' | 'pick' | 'target' | 'focus' | 'compare' | 'plan'
  value: string
}
export type QuestPeriod = {
  start: string
  end: string
  period?: string
  newGoals: number
  reviewedWorkouts: string[]
  goals: Goal[]
  swapped?: boolean
  completionBonus?: number
  bonusEarned?: boolean
  newBonus?: number
  legacy?: boolean
}
export type QuestState = Outfit & Record<Cadence, QuestPeriod> & {
  gender: Gender
  timezone: string
  asOf: string
  balance: number
  newPoints: number
  achievements?: { label: string; points: number }[]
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

export function goalLabel({ metric, target, label, needsTarget }: Goal) {
  if (needsTarget) return metric === 'target_days' ? 'Set a training days goal' : 'Set a workout minutes goal'
  if (label) return label
  // Previously issued periods retain their original labels until the next reset.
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
    default: return 'Workout quest'
  }
}

export function isReview(goal: Goal) {
  return goal.metric === 'reviewed' || goal.metric === 'review_then_train'
}

export const cadences = ['weekly', 'monthly'] as const
export type ReviewLinks = Partial<Record<Cadence, () => void>>

export function reviewQuest(state: QuestState | null, cadence?: Cadence) {
  if (!state) return
  const reviews = (cadence ? [cadence] : cadences).flatMap((key) => {
    const goal = state[key].goals.find(isReview)
    return goal ? [{ goal, workouts: state[key].reviewedWorkouts }] : []
  })
  return reviews.find(({ goal }) => !goal.earned) ?? reviews[0]
}

// A single review can advance both periods, each with its own eligibility and progress.
export function pendingReviews(state: QuestState | null, workout: { id: string; completed_at: string | null }) {
  if (!state || !workout.completed_at) return []
  const completed = Date.parse(workout.completed_at)
  return cadences.filter((cadence) => {
    const period = state[cadence]
    if (cadence === 'weekly' && period.period && !period.legacy && completed < Date.parse(period.start)) return false
    const review = reviewQuest(state, cadence)
    return review && !review.goal.earned && !review.workouts.includes(workout.id)
      && !(review.goal.metric === 'review_then_train' && review.workouts.length)
  })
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

export function questSummary({ weekly, monthly }: QuestState, canReview: boolean | ReviewLinks = true) {
  const goals = [...weekly.goals, ...monthly.goals]
  const remaining = goals.filter((goal) => !goal.earned)
  const next = remaining.find((goal) => {
    if (!isReview(goal)) return true
    if (typeof canReview === 'boolean') return canReview
    return canReview[weekly.goals.includes(goal) ? 'weekly' : 'monthly']
  })
  const awaitingReturn = weekly.goals.some((goal) =>
    goal.metric === 'review_then_train' && !goal.earned && weekly.reviewedWorkouts.length > 0)
  const fallback = awaitingReturn ? 'Train on another day to finish your review quest' : 'Finish a workout to review it'
  return {
    completed: goals.length - remaining.length,
    total: goals.length,
    hint: next ? goalLabel(next) : remaining.length ? fallback : 'All quests complete!',
  }
}
