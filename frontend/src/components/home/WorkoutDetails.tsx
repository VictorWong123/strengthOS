// Resolve and total only the sets for the workout open in the detail sheet.
import { useMemo } from 'react'
import { formatNumber } from '../../lib/formatters'
import type { WorkoutExercise, WorkoutSet } from '../../lib/types'
import { buildWorkoutDetails, type WorkoutIndex } from '../../lib/workoutSummary'
import { MetricCard } from '../ui'
import { WorkoutSetRow } from './WorkoutSetRow'

type WorkoutDetailsProps = {
  blocks: readonly WorkoutExercise[] | undefined
  setsByWorkoutExerciseId: WorkoutIndex['setsByWorkoutExerciseId']
  exerciseById: WorkoutIndex['exerciseById']
  onUpdateSet: (set: WorkoutSet, patch: Partial<Pick<WorkoutSet, 'weight' | 'reps'>>) => Promise<string | null>
}

export function WorkoutDetails({ blocks, setsByWorkoutExerciseId, exerciseById, onUpdateSet }: WorkoutDetailsProps) {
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
        {details.map((detail) => (
          <div key={detail.id} className="py-4">
            <h3 className="item-title truncate">{detail.exercise?.name ?? 'Unknown exercise'}</h3>
            {detail.exercise?.equipment ? <p className="mt-1 text-xs text-text-muted">{detail.exercise.equipment}</p> : null}
            <div className="mt-3 space-y-2">
              {detail.sets.length ? (
                detail.sets.map((set, index) => (
                  <WorkoutSetRow
                    key={set.id}
                    set={set}
                    displayOrder={index + 1}
                    onUpdate={onUpdateSet}
                  />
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
