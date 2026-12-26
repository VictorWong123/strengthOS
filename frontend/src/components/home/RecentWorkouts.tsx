// List recent sessions and count a review only when the user opens an eligible workout.
import { ChevronRight } from 'lucide-react'
import { useMemo, useState, type Ref } from 'react'
import { pendingReviews, type Cadence, type QuestState } from '../../lib/quests'
import type { Workout, WorkoutExercise, WorkoutSet } from '../../lib/types'
import { buildWorkoutPreview, workoutDateMs, type WorkoutIndex } from '../../lib/workoutSummary'
import { ReviewProgress } from '../quests/ReviewProgress'
import { BottomSheet, ConfirmDialog, DeleteTextButton, PrimaryButton, SecondaryButton, SectionHeader } from '../ui'
import { WorkoutDetails } from './WorkoutDetails'

type RecentWorkoutsProps = WorkoutIndex & {
  headingRef: Ref<HTMLHeadingElement>
  workouts: Workout[]
  quests: QuestState | null
  onReview: (workoutId: string) => void
  onDeleteWorkout: (workout: Workout) => Promise<string | null>
  onUpdateWorkoutSet: (
    workout: Workout,
    set: WorkoutSet,
    patch: Partial<Pick<WorkoutSet, 'weight' | 'reps'>>,
  ) => Promise<string | null>
}

export function RecentWorkouts({
  headingRef,
  workouts,
  workoutExercisesByWorkoutId,
  setsByWorkoutExerciseId,
  exerciseById,
  quests,
  onReview,
  onDeleteWorkout,
  onUpdateWorkoutSet,
}: RecentWorkoutsProps) {
  const [selection, setSelection] = useState<{ workout: Workout; reviewing: Cadence[] } | null>(null)
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const selectedWorkout = selection?.workout ?? null

  function openWorkout(workout: Workout) {
    const reviewing = pendingReviews(quests, workout)
    setSelection({ workout, reviewing })
    if (reviewing.length) onReview(workout.id)
  }

  function cancelDelete() {
    if (isDeleting) return
    setIsDeleteConfirmOpen(false)
    setDeleteError(null)
  }

  async function confirmDelete() {
    if (!selectedWorkout || isDeleting) return
    setIsDeleting(true)
    setDeleteError(null)
    try {
      const error = await onDeleteWorkout(selectedWorkout)
      if (error) return setDeleteError(error)
      setIsDeleteConfirmOpen(false)
      setSelection(null)
    } catch {
      setDeleteError('Workout could not be deleted. Try again.')
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <>
      <section className="border-t border-app-border pt-5">
        <SectionHeader ref={headingRef} tabIndex={-1} className="scroll-mt-[calc(76px+env(safe-area-inset-top))]">
          Recent workouts
        </SectionHeader>
        {workouts.length ? (
          <div className="mt-1 divide-y divide-app-border">
            {workouts.map((workout) => (
              <RecentWorkoutRow
                key={workout.id}
                workout={workout}
                blocks={workoutExercisesByWorkoutId.get(workout.id)}
                exerciseById={exerciseById}
                reviewed={!pendingReviews(quests, workout).length && Boolean(quests?.weekly.reviewedWorkouts.includes(workout.id)
                  || quests?.monthly.reviewedWorkouts.includes(workout.id))}
                onSelect={openWorkout}
              />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-text-secondary">Finish a workout to see it here.</p>
        )}
      </section>

      <BottomSheet
        open={Boolean(selectedWorkout && !isDeleteConfirmOpen)}
        onClose={() => setSelection(null)}
        title={selectedWorkout?.name || 'Workout'}
        description={selectedWorkout ? formatWorkoutDate(selectedWorkout) : undefined}
        footer={selectedWorkout ? (
          <DeleteTextButton
            label="Delete workout"
            onClick={() => {
              setIsDeleteConfirmOpen(true)
              setDeleteError(null)
            }}
          />
        ) : undefined}
      >
        {selection && quests && (
          <ReviewProgress state={quests} periods={selection.reviewing} workoutId={selection.workout.id} />
        )}
        {selectedWorkout && (
          <WorkoutDetails
            blocks={workoutExercisesByWorkoutId.get(selectedWorkout.id)}
            setsByWorkoutExerciseId={setsByWorkoutExerciseId}
            exerciseById={exerciseById}
            onUpdateSet={(set, patch) => onUpdateWorkoutSet(selectedWorkout, set, patch)}
          />
        )}
      </BottomSheet>

      <ConfirmDialog
        open={isDeleteConfirmOpen}
        onClose={cancelDelete}
        title={`Delete ${selectedWorkout?.name || 'workout'}?`}
        description={selectedWorkout ? formatWorkoutDate(selectedWorkout) : undefined}
        footer={
          <div className="flex gap-3">
            <SecondaryButton className="flex-1" disabled={isDeleting} onClick={cancelDelete}>
              Cancel
            </SecondaryButton>
            <PrimaryButton
              className="flex-1 bg-accent-danger active:bg-red-800"
              disabled={isDeleting}
              onClick={() => void confirmDelete()}
            >
              {isDeleting ? 'Deleting…' : 'Delete'}
            </PrimaryButton>
          </div>
        }
      >
        {deleteError ? (
          <p role="alert" className="rounded-card bg-surface-danger p-3 text-sm text-accent-danger">{deleteError}</p>
        ) : (
          <p className="text-sm text-text-secondary">
            This permanently deletes this workout, its exercises, and all logged sets. This action cannot be undone.
          </p>
        )}
      </ConfirmDialog>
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
          <span className="item-title truncate">{workout.name || 'Workout'}</span>
          {reviewed ? <span className="text-xs font-medium text-accent-done">Reviewed</span> : null}
        </span>
        <span className="mt-0.5 block text-sm text-text-secondary">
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
