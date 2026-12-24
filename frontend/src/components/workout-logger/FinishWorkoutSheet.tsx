import type { Exercise, ExerciseRecord, Workout, WorkoutExercise, WorkoutSet } from '../../lib/types'
import { BottomSheet, DeleteIconButton, MetricCard, PrimaryButton } from '../ui'

type WorkoutPr = {
  exerciseName: string
  kind: 'Max Weight' | 'Volume'
  value: number
  previous: number
  unit: string
}

export function FinishWorkoutSheet({
  open,
  workout,
  workoutExercises,
  setsByWorkoutExercise,
  exerciseById,
  historicalRecordsByExerciseId,
  onClose,
  onSave,
  onDiscard,
}: {
  open: boolean
  workout: Workout
  workoutExercises: WorkoutExercise[]
  setsByWorkoutExercise: Map<string, WorkoutSet[]>
  exerciseById: Map<string, Exercise>
  historicalRecordsByExerciseId: Map<string, ExerciseRecord>
  onClose: () => void
  onSave: () => void
  onDiscard: () => void
}) {
  const summary = buildWorkoutSummary({
    workout,
    workoutExercises,
    setsByWorkoutExercise,
    exerciseById,
    historicalRecordsByExerciseId,
  })

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Finish Workout"
      description="Review the session before saving."
      footer={
        <div className="grid gap-3">
          <PrimaryButton onClick={onSave}>Save Workout</PrimaryButton>
        </div>
      }
      headerAction={
        <DeleteIconButton
          label="Discard workout"
          className="mr-2 h-10 w-10"
          onClick={onDiscard}
        />
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-[1.4fr_0.8fr_1fr] gap-2 sm:grid-cols-3 sm:gap-3">
          <MetricCard label="Lifted" value={`${formatNumber(summary.totalVolume)} lb`} valueClassName="text-lg" />
          <MetricCard label="Sets" value={String(summary.completedSets)} valueClassName="text-lg" />
          <MetricCard label="Time" value={formatDuration(summary.durationSeconds)} valueClassName="text-lg" />
        </div>

        <div>
          <h3 className="text-base font-semibold">Records</h3>
          {summary.prs.length ? (
            <div className="mt-3 space-y-2">
              {summary.prs.map((pr) => (
                <div key={`${pr.exerciseName}-${pr.kind}`} className="rounded-2xl border border-accent-done/20 bg-surface-success px-3 py-3">
                  <div className="text-sm font-semibold text-accent-done">{pr.kind} PR</div>
                  <div className="mt-1 text-sm">{pr.exerciseName}</div>
                  <div className="mt-1 text-xs text-text-secondary">
                    {formatNumber(pr.value)} {pr.unit}
                    {pr.previous > 0 ? ` beat ${formatNumber(pr.previous)} ${pr.unit}` : ' first recorded PR'}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 rounded-2xl bg-surface-input px-3 py-3 text-sm text-text-secondary">No new PRs this session.</p>
          )}
        </div>
      </div>
    </BottomSheet>
  )
}

function buildWorkoutSummary({
  workout,
  workoutExercises,
  setsByWorkoutExercise,
  exerciseById,
  historicalRecordsByExerciseId,
}: {
  workout: Workout
  workoutExercises: WorkoutExercise[]
  setsByWorkoutExercise: Map<string, WorkoutSet[]>
  exerciseById: Map<string, Exercise>
  historicalRecordsByExerciseId: Map<string, ExerciseRecord>
}) {
  const prs: WorkoutPr[] = []
  let totalVolume = 0
  let completedSets = 0

  for (const workoutExercise of workoutExercises) {
    const exercise = exerciseById.get(workoutExercise.exercise_id)
    const liftSets = (setsByWorkoutExercise.get(workoutExercise.id) ?? []).filter(isLiftSet)
    if (!liftSets.length) continue

    const exerciseVolume = liftSets.reduce((total, set) => total + (set.weight ?? 0) * (set.reps ?? 0), 0)
    const maxWeight = Math.max(...liftSets.map((set) => set.weight ?? 0))
    const previous = historicalRecordsByExerciseId.get(workoutExercise.exercise_id) ?? { maxWeight: 0, volume: 0 }
    const exerciseName = exercise?.name ?? 'Exercise'

    totalVolume += exerciseVolume
    completedSets += liftSets.length

    if (maxWeight > previous.maxWeight) {
      prs.push({
        exerciseName,
        kind: 'Max Weight',
        value: maxWeight,
        previous: previous.maxWeight,
        unit: 'lb',
      })
    }

    if (exerciseVolume > previous.volume) {
      prs.push({
        exerciseName,
        kind: 'Volume',
        value: exerciseVolume,
        previous: previous.volume,
        unit: 'lb',
      })
    }
  }

  return {
    totalVolume,
    completedSets,
    durationSeconds: Math.max(0, Math.round((Date.now() - new Date(workout.started_at).getTime()) / 1000)),
    prs,
  }
}

function isLiftSet(set: WorkoutSet): boolean {
  return Boolean(set.is_completed && set.weight && set.reps)
}

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value)
}
