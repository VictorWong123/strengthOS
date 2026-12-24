// Resolve and total only the sets for the workout open in the detail sheet.
import { useMemo } from 'react'
import { formatNumber } from '../../lib/formatters'
import type { WorkoutExercise } from '../../lib/types'
import { buildWorkoutDetails, formatWorkoutSet, type WorkoutIndex } from '../../lib/workoutSummary'
import { MetricCard } from '../ui'

type WorkoutDetailsProps = {
  blocks: readonly WorkoutExercise[] | undefined
  setsByWorkoutExerciseId: WorkoutIndex['setsByWorkoutExerciseId']
  exerciseById: WorkoutIndex['exerciseById']
}

export function WorkoutDetails({ blocks, setsByWorkoutExerciseId, exerciseById }: WorkoutDetailsProps) {
  const { details, completedSets, totalVolume } = useMemo(
    () => buildWorkoutDetails(blocks, setsByWorkoutExerciseId, exerciseById),
    [blocks, setsByWorkoutExerciseId, exerciseById],
  )

  if (!details.length) {
    return <p className="rounded-card bg-surface-input p-4 text-sm text-text-secondary">No exercises were logged for this workout.</p>
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <MetricCard label="Completed sets" value={String(completedSets)} />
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
                    <span className="text-text-secondary">{formatWorkoutSet(set)}</span>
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
