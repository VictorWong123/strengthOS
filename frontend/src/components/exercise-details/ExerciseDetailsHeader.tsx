// Exercise identity and the close control for the details dialog.
import type { Exercise } from '../../lib/types'
import { Badge, TextButton } from '../ui'

type Props = {
  exercise: Exercise
  titleId: string
  onClose: () => void
}

export function ExerciseDetailsHeader({ exercise, titleId, onClose }: Props) {
  const muscles = [...new Set([exercise.primary_muscle, ...exercise.secondary_muscles].filter(Boolean))]
  return (
    <header className="shrink-0 border-b border-app-border px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} className="min-w-0 break-words pt-1 text-2xl font-semibold">{exercise.name}</h2>
        <TextButton aria-label="Close exercise details" onClick={onClose}>Close</TextButton>
      </div>
      {exercise.equipment || muscles.length ? (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {exercise.equipment ? <Badge className="bg-surface-blue text-accent-blue">{exercise.equipment}</Badge> : null}
          {muscles.map((muscle) => <Badge key={muscle}>{muscle}</Badge>)}
        </div>
      ) : null}
    </header>
  )
}
