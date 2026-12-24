// Keep exercises with no media source free of an empty image panel.
import type { Exercise } from '../../lib/types'
import { ExerciseMedia } from '../ExerciseMedia'

export function ExerciseDemonstration({ exercise }: { exercise: Exercise }) {
  const sources = [exercise.animation_url, exercise.image_url, exercise.thumbnail_url]
    .filter((url): url is string => Boolean(url))
  if (!sources.length) return null

  return (
    <div className="overflow-hidden rounded-card border border-app-border bg-surface-card">
      <ExerciseMedia
        src={sources}
        alt={`${exercise.name} demonstration`}
        loading="eager"
        controls
        className="max-h-[min(30dvh,18rem)] w-full object-contain"
        fallback={null}
      />
    </div>
  )
}
