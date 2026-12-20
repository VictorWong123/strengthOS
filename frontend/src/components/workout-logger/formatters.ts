import type { WorkoutSet } from '../../lib/types'

export function formatRestDuration(totalSeconds: number): string {
  const normalizedSeconds = Math.max(0, Math.ceil(totalSeconds))
  const minutes = Math.floor(normalizedSeconds / 60)
  const seconds = normalizedSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function formatPreviousSet(set: WorkoutSet): string {
  if (set.weight !== null && set.reps !== null) return `${set.weight} x ${set.reps}`
  if (set.reps !== null) return `${set.reps} reps`
  return '--'
}
