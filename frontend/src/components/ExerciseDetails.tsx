import { useId, type ReactNode } from 'react'
import { bestCompletedSet, estimatedOneRepMax } from '../lib/performance'
import type { Exercise, WorkoutSet } from '../lib/types'
import { ExerciseMedia } from './ExerciseMedia'
import { Badge, SurfaceCard, TextButton } from './ui'
import { useOverlayBehavior } from './ui/overlayBehavior'

type Props = {
  exercise: Exercise
  sets: WorkoutSet[]
  open?: boolean
  onClose: () => void
  action?: ReactNode
}

export function ExerciseDetails({ exercise, sets, open = true, onClose, action }: Props) {
  const titleId = useId()
  const containerRef = useOverlayBehavior(open, onClose)
  const bestSet = bestCompletedSet(sets)
  const bestE1rm = bestSet ? estimatedOneRepMax(bestSet) : null

  if (!open) return null

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 overflow-y-auto bg-overlay p-4 pt-[max(1rem,env(safe-area-inset-top))]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <SurfaceCard className="mx-auto max-w-app space-y-5 shadow-panel">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-2xl font-semibold">{exercise.name}</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {exercise.equipment ? <Badge className="bg-surface-blue text-accent-blue">{exercise.equipment}</Badge> : null}
              {exercise.primary_muscle ? <Badge>{exercise.primary_muscle}</Badge> : null}
              {exercise.secondary_muscles.map((muscle) => (
                <Badge key={muscle}>{muscle}</Badge>
              ))}
            </div>
          </div>
          <TextButton aria-label="Close exercise details" onClick={onClose}>Close</TextButton>
        </div>
        <div className="overflow-hidden rounded-card border border-app-border bg-surface-input">
          <ExerciseMedia
            src={[exercise.animation_url, exercise.image_url, exercise.thumbnail_url].filter(Boolean) as string[]}
            alt={`${exercise.name} demonstration`}
            loading="eager"
            controls
            className="max-h-96 w-full object-contain"
            videoClassName="max-h-96 w-full bg-surface-card object-contain"
            fallback={<div className="p-4 text-center text-sm text-text-muted">No demonstration available.</div>}
          />
        </div>
        <div>
          <h3 className="font-semibold">Instructions</h3>
          {exercise.instructions.length ? (
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-text-secondary">
              {exercise.instructions.map((step, index) => (
                <li key={`${exercise.id}-${index}`}>{step}</li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-sm text-text-muted">No instructions are available for this exercise.</p>
          )}
        </div>
        <div className="grid grid-cols-[1fr_1.4fr_1fr] gap-2 sm:grid-cols-3">
          <Metric label="Sets" value={String(sets.length)} />
          <Metric label="Best" value={bestSet ? `${bestSet.weight} x ${bestSet.reps}` : '-'} />
          <Metric label="1RM" value={bestE1rm ? `${bestE1rm}` : '-'} />
        </div>
        {action ? <div className="grid gap-3">{action}</div> : null}
      </SurfaceCard>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-button bg-surface-input px-2 py-3 min-[375px]:px-3">
      <div className="text-xs uppercase text-text-muted">{label}</div>
      <div className="mt-1 break-words text-base font-semibold">{value}</div>
    </div>
  )
}
