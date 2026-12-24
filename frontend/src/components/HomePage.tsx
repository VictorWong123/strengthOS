import { useRef, type ReactNode } from 'react'
import { reviewQuest } from '../lib/quests'
import type { Workout } from '../lib/types'
import type { WeeklySummary, WorkoutIndex } from '../lib/workoutSummary'
import { RecentWorkouts } from './home/RecentWorkouts'
import { WeeklyStats } from './home/WeeklyStats'
import { HomeAvatar } from './quests/HomeAvatar'
import { Points } from './quests/Points'
import type { Quests } from './quests/useQuests'
import { MobileHeader, Wordmark } from './ui'

type HomePageProps = WorkoutIndex & {
  banners: ReactNode
  completedWorkouts: Workout[]
  weeklySummary: WeeklySummary
  quests: Quests
  onOpenProfile: () => void
}

export function HomePage({
  banners,
  completedWorkouts,
  weeklySummary,
  quests,
  onOpenProfile,
  ...workoutIndex
}: HomePageProps) {
  const recent = useRef<HTMLHeadingElement>(null)
  const recentWorkouts = completedWorkouts.slice(0, 5)
  const review = reviewQuest(quests.data)
  const canReview = review && !review.goal.earned && recentWorkouts.some((workout) => !review.workouts.includes(workout.id))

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
      <MobileHeader
        title={<><span className="sr-only">Home · </span><Wordmark /></>}
        rightAction={quests.data && <Points value={quests.data.balance} />}
      />
      {banners}
      <HomeAvatar
        quests={quests}
        onOpenProfile={onOpenProfile}
        onFindWorkout={canReview ? findWorkout : undefined}
      />
      <WeeklyStats summary={weeklySummary} />
      <RecentWorkouts
        {...workoutIndex}
        headingRef={recent}
        workouts={recentWorkouts}
        review={review}
        onReview={quests.reviewWorkout}
      />
    </div>
  )
}
