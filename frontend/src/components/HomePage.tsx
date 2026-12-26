import { useRef, type ReactNode } from 'react'
import { pendingReviews, type ReviewLinks } from '../lib/quests'
import type { Workout, WorkoutSet } from '../lib/types'
import type { WeeklySummary, WorkoutIndex } from '../lib/workoutSummary'
import { RecentWorkouts } from './home/RecentWorkouts'
import { WeeklyStats } from './home/WeeklyStats'
import { HomeAvatar } from './quests/HomeAvatar'
import { Points } from './quests/Points'
import type { Quests } from './quests/useQuests'
import { MobileHeader } from './ui'

type HomePageProps = WorkoutIndex & {
  banners: ReactNode
  completedWorkouts: Workout[]
  weeklySummary: WeeklySummary
  quests: Quests
  onOpenProfile: () => void
  onDeleteWorkout: (workout: Workout) => Promise<string | null>
  onUpdateWorkoutSet: (
    workout: Workout,
    set: WorkoutSet,
    patch: Partial<Pick<WorkoutSet, 'weight' | 'reps'>>,
  ) => Promise<string | null>
}

export function HomePage({
  banners,
  completedWorkouts,
  weeklySummary,
  quests,
  onOpenProfile,
  onDeleteWorkout,
  onUpdateWorkoutSet,
  ...workoutIndex
}: HomePageProps) {
  const recent = useRef<HTMLHeadingElement>(null)
  const recentWorkouts = completedWorkouts.slice(0, 5)
  const reviewLinks: ReviewLinks = {}
  for (const workout of recentWorkouts) {
    for (const cadence of pendingReviews(quests.data, workout)) reviewLinks[cadence] = findWorkout
  }

  function findWorkout() {
    quests.setDetailsOpen(false)
    // Wait for the sheet to restore focus and release the page scroll lock.
    requestAnimationFrame(() => {
      recent.current?.focus({ preventScroll: true })
      recent.current?.scrollIntoView({ block: 'start' })
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <MobileHeader title="Home" rightAction={quests.data && <Points value={quests.data.balance} />} />
      {banners}
      <HomeAvatar
        quests={quests}
        onOpenProfile={onOpenProfile}
        reviewLinks={reviewLinks}
      />
      <WeeklyStats summary={weeklySummary} />
      <RecentWorkouts
        {...workoutIndex}
        headingRef={recent}
        workouts={recentWorkouts}
        quests={quests.data}
        onReview={quests.reviewWorkout}
        onDeleteWorkout={onDeleteWorkout}
        onUpdateWorkoutSet={onUpdateWorkoutSet}
      />
    </div>
  )
}
