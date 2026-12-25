export function summarizeExercises(names: string[]) {
  const preview = names.slice(0, 3).join(', ')
  return names.length > 3 ? `${preview} +${names.length - 3}\u00a0more` : preview
}

export type RoutineTarget = {
  minReps: string
  maxReps: string
  rpe: string
}

export function parseRoutineTarget(targetReps: string | null): RoutineTarget {
  if (!targetReps) {
    return { minReps: '', maxReps: '', rpe: '' }
  }

  const effortOnly = targetReps.match(/^\s*@\s*(\d+(?:\.\d+)?)\s*$/)
  if (effortOnly) return { minReps: '', maxReps: '', rpe: effortOnly[1] }

  const match = targetReps.match(/^\s*(\d+)(?:\s*-\s*(\d+))?(?:\s*@\s*(\d+(?:\.\d+)?))?\s*$/)
  if (!match) {
    return { minReps: targetReps.trim(), maxReps: '', rpe: '' }
  }

  return {
    minReps: match[1] ?? '',
    maxReps: match[2] ?? '',
    rpe: match[3] ?? '',
  }
}

export function formatRoutineTarget(target: RoutineTarget): string | null {
  const min = target.minReps.trim()
  const max = target.maxReps.trim()
  const rpe = target.rpe.trim()

  if (!min && !max && !rpe) return null

  const repText = min && max ? `${min}-${max}` : min || max
  if (!repText) return rpe ? `@${rpe}` : null

  return rpe ? `${repText} @${rpe}` : repText
}
