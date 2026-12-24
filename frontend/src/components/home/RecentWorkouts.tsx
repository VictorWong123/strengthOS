// List recent sessions and count a review only when the user opens an eligible workout.
import { ChevronRight } from 'lucide-react'
import { useMemo, useState, type Ref } from 'react'
import type { reviewQuest } from '../../lib/quests'
import type { Workout, WorkoutExercise } from '../../lib/types'
import { buildWorkoutPreview, workoutDateMs, type WorkoutIndex } from '../../lib/workoutSummary'
import { Points } from '../quests/Points'
import { BottomSheet } from '../ui'
import { WorkoutDetails } from './WorkoutDetails'

type RecentWorkoutsProps = WorkoutIndex & {
  headingRef: Ref<HTMLHeadingElement>
  workouts: Workout[]
  review: ReturnType<typeof reviewQuest>
  onReview: (workoutId: string) => void
}

export function RecentWorkouts({
  headingRef,
  workouts,
  workoutExercisesByWorkoutId,
  setsByWorkoutExerciseId,
  exerciseById,
  review,
  onReview,
}: RecentWorkoutsProps) {
  const [selection, setSelection] = useState<{ workout: Workout; reviewing: boolean } | null>(null)
  const selectedWorkout = selection?.workout ?? null

  function openWorkout(workout: Workout) {
    const reviewing = !!review && !review.goal.earned && !review.workouts.includes(workout.id)
    setSelection({ workout, reviewing })
    if (reviewing) onReview(workout.id)
  }

  return (
    <>
      <section className="border-t border-app-border pt-5">
        <h2 ref={headingRef} tabIndex={-1} className="scroll-mt-[calc(76px+env(safe-area-inset-top))] text-xl font-semibold tracking-tight">
          Recent workouts
        </h2>
        {workouts.length ? (
          <div className="mt-1 divide-y divide-app-border">
            {workouts.map((workout) => (
              <RecentWorkoutRow
                key={workout.id}
                workout={workout}
                blocks={workoutExercisesByWorkoutId.get(workout.id)}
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
        {selectedWorkout && (
          <WorkoutDetails
            blocks={workoutExercisesByWorkoutId.get(selectedWorkout.id)}
            setsByWorkoutExerciseId={setsByWorkoutExerciseId}
            exerciseById={exerciseById}
          />
        )}
      </BottomSheet>
    </>
  )
}

function RecentWorkoutRow({
  workout,
  blocks,
  exerciseById,
  reviewed,
  onSelect,
}: {
  workout: Workout
  blocks: readonly WorkoutExercise[] | undefined
  exerciseById: WorkoutIndex['exerciseById']
  reviewed?: boolean
  onSelect: (workout: Workout) => void
}) {
  const { count, summary } = useMemo(() => buildWorkoutPreview(blocks, exerciseById), [blocks, exerciseById])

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
          {formatWorkoutDate(workout)} · {count} {count === 1 ? 'exercise' : 'exercises'}
        </span>
        <span className="mt-1 line-clamp-2 text-pretty text-sm text-text-secondary">{summary}</span>
      </span>
      <ChevronRight className="shrink-0 text-text-muted" size={18} aria-hidden="true" />
    </button>
  )
}

function formatWorkoutDate(workout: Workout) {
  return new Date(workoutDateMs(workout)).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}
