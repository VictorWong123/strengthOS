import { ChevronRight } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { reviewQuest } from '../lib/quests'
import { summarizeExercises } from '../lib/training'
import type { Exercise, Workout, WorkoutExercise, WorkoutSet } from '../lib/types'
import { HomeAvatar } from './quests/HomeAvatar'
import { Points } from './quests/Points'
import type { Quests } from './quests/useQuests'
import { BottomSheet, MetricCard, MobileHeader, Wordmark } from './ui'

type WeeklySummary = {
  workoutCount: number
  poundsLifted: number
  exercisesCompleted: number
  heaviestExercise: string | null
}

type HomePageProps = {
  banners: ReactNode
  completedWorkouts: Workout[]
  workoutExercises: WorkoutExercise[]
  sets: WorkoutSet[]
  exerciseById: Map<string, Exercise>
  weeklySummary: WeeklySummary
  quests: Quests
  onOpenProfile: () => void
}

type WorkoutDetail = {
  exercise: Exercise | null
  sets: WorkoutSet[]
}

export function HomePage({
  banners,
  completedWorkouts,
  workoutExercises,
  sets,
  exerciseById,
  weeklySummary,
  quests,
  onOpenProfile,
}: HomePageProps) {
  const [selection, setSelection] = useState<{ workout: Workout; reviewing: boolean } | null>(null)
  const selectedWorkout = selection?.workout ?? null
  const review = reviewQuest(quests.data)

  function openWorkout(workout: Workout) {
    const reviewing = !!review && !review.goal.earned && !review.workouts.includes(workout.id)
    setSelection({ workout, reviewing })
    if (reviewing) quests.reviewWorkout(workout.id)
  }

  const recent = useRef<HTMLHeadingElement>(null)

  function findWorkout() {
    quests.setDetailsOpen(false)
    // Wait for the sheet to restore focus and release the page scroll lock.
    requestAnimationFrame(() => {
      recent.current?.focus({ preventScroll: true })
      recent.current?.scrollIntoView({ block: 'start' })
    })
  }

  const recentWorkouts = completedWorkouts.slice(0, 5)
  const canReview = review && !review.goal.earned && recentWorkouts.some((workout) => !review.workouts.includes(workout.id))
  const selectedWorkoutDetails = useWorkoutDetails(selectedWorkout, workoutExercises, sets, exerciseById)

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

      <section className="py-2">
        <h2 className="text-xl font-semibold tracking-tight">This week</h2>
        <div className="mt-3 grid grid-cols-[1fr_1fr_1.2fr] gap-3">
          <MetricCard label="Workouts" value={String(weeklySummary.workoutCount)} valueClassName="text-2xl" />
          <MetricCard label="Exercises" value={String(weeklySummary.exercisesCompleted)} valueClassName="text-2xl" />
          <MetricCard label="Pounds lifted" value={formatNumber(weeklySummary.poundsLifted)} valueClassName="text-2xl" />
        </div>
        {weeklySummary.heaviestExercise && (
          <div className="mt-3 flex items-baseline justify-between gap-3 text-sm">
            <span className="shrink-0 text-text-secondary">Heaviest lift</span>
            <span className="break-words text-right font-medium">{weeklySummary.heaviestExercise}</span>
          </div>
        )}
      </section>

      <section className="border-t border-app-border pt-5">
        <h2 ref={recent} tabIndex={-1} className="scroll-mt-[calc(76px+env(safe-area-inset-top))] text-xl font-semibold tracking-tight">
          Recent workouts
        </h2>
        {recentWorkouts.length ? (
          <div className="mt-1 divide-y divide-app-border">
            {recentWorkouts.map((workout) => (
              <RecentWorkoutRow
                key={workout.id}
                workout={workout}
                workoutExercises={workoutExercises}
                sets={sets}
                exerciseById={exerciseById}
                reviewed={review && !review.goal.earned && review.workouts.includes(workout.id)}
                onSelect={openWorkout}
              />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-text-secondary">Finish a workout to see it here.</p>
        )}
      </section>

      <BottomSheet
        open={Boolean(selectedWorkout)}
        onClose={() => setSelection(null)}
        title={selectedWorkout?.name || 'Workout'}
        description={selectedWorkout ? formatWorkoutDate(selectedWorkout) : undefined}
      >
        {selection?.reviewing && review?.workouts.includes(selection.workout.id) ? (
          <div role="status" className="mb-3 flex items-center justify-between rounded-card bg-surface-success p-3 text-sm font-semibold text-accent-done">
            {review.goal.earned ? (
              <>Review quest complete! <Points value={review.goal.points} reward /></>
            ) : `${review.goal.progress} of ${review.goal.target} workouts reviewed`}
          </div>
        ) : null}
        <WorkoutDetails details={selectedWorkoutDetails} />
      </BottomSheet>
    </div>
  )
}

function RecentWorkoutRow({
  workout,
  workoutExercises,
  sets,
  exerciseById,
  reviewed,
  onSelect,
}: {
  workout: Workout
  workoutExercises: WorkoutExercise[]
  sets: WorkoutSet[]
  exerciseById: Map<string, Exercise>
  reviewed?: boolean
  onSelect: (workout: Workout) => void
}) {
  const details = useWorkoutDetails(workout, workoutExercises, sets, exerciseById)

  return (
    <button
      type="button"
      className="flex w-full items-center gap-3 py-4 text-left active:bg-surface-input"
      onClick={() => onSelect(workout)}
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate font-semibold">{workout.name || 'Workout'}</span>
          {reviewed ? <span className="text-xs font-medium text-accent-done">Reviewed</span> : null}
        </span>
        <span className="mt-0.5 block text-[13px] text-text-secondary">
          {formatWorkoutDate(workout)} · {details.length} {details.length === 1 ? 'exercise' : 'exercises'}
        </span>
        <span className="mt-1 line-clamp-2 text-pretty text-sm text-text-secondary">{summarizeWorkout(details)}</span>
      </span>
      <ChevronRight className="shrink-0 text-text-muted" size={18} aria-hidden="true" />
    </button>
  )
}

function useWorkoutDetails(
  workout: Workout | null,
  workoutExercises: WorkoutExercise[],
  sets: WorkoutSet[],
  exerciseById: Map<string, Exercise>,
) {
  return useMemo(() => {
    if (!workout) return []
    return workoutExercises
      .filter((item) => item.workout_id === workout.id)
      .sort((left, right) => left.exercise_order - right.exercise_order)
      .map((item): WorkoutDetail => ({
        exercise: exerciseById.get(item.exercise_id) ?? null,
        sets: sets
          .filter((set) => set.workout_exercise_id === item.id)
          .sort((left, right) => left.set_order - right.set_order),
      }))
  }, [exerciseById, sets, workout, workoutExercises])
}

function WorkoutDetails({ details }: { details: WorkoutDetail[] }) {
  const completedSets = details.flatMap((detail) => detail.sets.filter((set) => set.is_completed))
  const totalVolume = completedSets.reduce((total, set) => total + (set.weight ?? 0) * (set.reps ?? 0), 0)

  if (!details.length) {
    return <p className="rounded-card bg-surface-input p-4 text-sm text-text-secondary">No exercises were logged for this workout.</p>
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <MetricCard label="Completed sets" value={String(completedSets.length)} />
        <MetricCard label="Volume" value={`${formatNumber(totalVolume)} lb`} />
      </div>
      <div className="divide-y divide-app-border border-t border-app-border">
        {details.map((detail, index) => (
          <div key={`${detail.exercise?.id ?? 'unknown'}-${index}`} className="py-4">
            <h3 className="truncate font-semibold">{detail.exercise?.name ?? 'Unknown exercise'}</h3>
            {detail.exercise?.equipment ? <p className="mt-1 text-xs text-text-muted">{detail.exercise.equipment}</p> : null}
            <div className="mt-3 space-y-2">
              {detail.sets.length ? (
                detail.sets.map((set) => (
                  <div key={set.id} className="grid grid-cols-[48px_1fr] gap-2 text-sm">
                    <span className="text-text-muted">Set {set.set_order}</span>
                    <span className="text-text-secondary">{formatSet(set)}</span>
                  </div>
                ))
              ) : (
                <p className="text-sm text-text-secondary">No sets logged.</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function summarizeWorkout(details: WorkoutDetail[]) {
  if (!details.length) return 'No exercises logged.'
  return summarizeExercises(details.map((detail) => detail.exercise?.name ?? 'Unknown exercise'))
}

function formatSet(set: WorkoutSet) {
  const status = set.is_completed ? '' : ' planned'
  if (set.weight && set.reps) return `${formatNumber(set.weight)} lb x ${set.reps}${status}`
  if (set.reps) return `${set.reps} reps${status}`
  return set.is_completed ? 'Completed' : 'Not completed'
}

function formatWorkoutDate(workout: Workout) {
  return new Date(workout.completed_at ?? workout.started_at).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatNumber(value: number) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value)
}
