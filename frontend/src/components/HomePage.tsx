import { useMemo, useState, type ReactNode } from 'react'
import { reviewQuest } from '../lib/quests'
import type { Exercise, Workout, WorkoutExercise, WorkoutSet } from '../lib/types'
import { HomeAvatar } from './quests/HomeAvatar'
import { Points } from './quests/Points'
import type { Quests } from './quests/useQuests'
import { BottomSheet, MetricCard, MobileHeader, SurfaceCard, TextButton } from './ui'

type WeeklySummary = {
  workoutCount: number
  poundsLifted: number
  exercisesCompleted: number
  heaviestExercise: string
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

  const recentWorkouts = completedWorkouts.slice(0, 5)
  const selectedWorkoutDetails = useWorkoutDetails(selectedWorkout, workoutExercises, sets, exerciseById)

  return (
    <div className="flex flex-col gap-4">
      <MobileHeader
        title={<h1 className="text-4xl font-bold tracking-tight">Home</h1>}
        leftAction={quests.data ? (
          <Points value={quests.data.balance} className="rounded-full bg-surface-warning px-2 py-1.5 text-xs min-[375px]:px-2.5 min-[375px]:text-sm" />
        ) : null}
        rightAction={
          <TextButton className="bg-surface-card px-3 shadow-card" aria-label="Open profile" onClick={onOpenProfile}>
            Profile
          </TextButton>
        }
      />
      {banners}
      <HomeAvatar quests={quests} onOpenProfile={onOpenProfile} />

      <SurfaceCard className="overflow-hidden p-0">
        <h2 className="px-4 pt-4 text-xl font-semibold">Weekly Summary</h2>
        <div className="mt-3 grid grid-cols-2 gap-px border-t border-app-border bg-app-border [&>div]:rounded-none [&>div]:bg-surface-card [&>div]:px-4">
          <MetricCard label="Workouts" value={String(weeklySummary.workoutCount)} valueClassName="text-accent-blue" />
          <MetricCard label="Pounds Lifted" value={formatNumber(weeklySummary.poundsLifted)} />
          <MetricCard label="Exercises" value={String(weeklySummary.exercisesCompleted)} />
          <MetricCard label="Heaviest Lift" value={weeklySummary.heaviestExercise} valueClassName="line-clamp-2" />
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-0">
        <div className="p-4">
          <h2 className="text-xl font-semibold">Recent Workouts</h2>
          {recentWorkouts.length ? (
            <div className="mt-3 divide-y divide-app-border">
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
        </div>
      </SurfaceCard>

      <BottomSheet
        open={Boolean(selectedWorkout)}
        onClose={() => setSelection(null)}
        title={selectedWorkout?.name || 'Workout'}
        description={selectedWorkout ? formatWorkoutDate(selectedWorkout) : undefined}
        className="h-[min(78dvh,720px)]"
        position="top"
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
      className="block w-full py-3 text-left transition first:pt-0 last:pb-0 active:bg-surface-elevated"
      onClick={() => onSelect(workout)}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-base font-semibold">{workout.name || 'Workout'}</p>
        {reviewed ? <span className="text-xs font-medium text-accent-done">Reviewed</span> : null}
      </div>
      <div className="mt-1 flex flex-wrap justify-between gap-x-2 text-sm text-text-secondary">
        <span>{formatWorkoutDate(workout)}</span>
        <span>{details.length} exercises</span>
      </div>
      <p className="mt-1 line-clamp-2 text-sm text-text-secondary">{summarizeWorkout(details)}</p>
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
        <MetricCard label="Completed Sets" value={String(completedSets.length)} />
        <MetricCard label="Volume" value={formatNumber(totalVolume)} />
      </div>
      <div className="space-y-3">
        {details.map((detail, index) => (
          <div key={`${detail.exercise?.id ?? 'unknown'}-${index}`} className="rounded-card border border-app-border bg-surface-input p-3">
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
  const names = details.map((detail) => detail.exercise?.name).filter(Boolean)
  if (!names.length) return 'No exercises logged.'
  return names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3} more` : '')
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
