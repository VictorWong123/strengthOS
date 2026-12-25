import type { Exercise, Routine, RoutineExercise } from './types'
import { formatRoutineTarget, parseRoutineTarget } from './training'

export type DraftRoutineExercise = RoutineExercise & {
  exercise: Exercise | null
  minReps: string
  maxReps: string
  targetRpe: string
}

export type RoutineDraft = {
  sourceKey: string
  routineId: string | null
  name: string
  notes: string
  exercises: DraftRoutineExercise[]
}

export type RoutineExercisePatch = Partial<Pick<DraftRoutineExercise, 'target_sets' | 'minReps' | 'maxReps' | 'targetRpe'>>

export function buildRoutineDraft({
  routine,
  routineExercises = [],
  exerciseById,
}: {
  routine?: Routine
  routineExercises?: RoutineExercise[]
  exerciseById: Map<string, Exercise>
}): RoutineDraft {
  return {
    sourceKey: routine?.id ?? 'new',
    routineId: routine?.id ?? null,
    name: routine?.name ?? '',
    notes: routine?.notes ?? '',
    exercises: routineExercises.map((item) => buildDraftRoutineExercise(item, exerciseById.get(item.exercise_id) ?? null)),
  }
}

function buildDraftRoutineExercise(item: RoutineExercise, exercise: Exercise | null): DraftRoutineExercise {
  const target = parseRoutineTarget(item.target_reps)
  return {
    ...item,
    exercise,
    minReps: target.minReps,
    maxReps: target.maxReps,
    targetRpe: target.rpe || String(item.target_rpe ?? ''),
  }
}

export function appendExercise(draft: RoutineDraft, exercise: Exercise, id: string, createdAt: string): RoutineDraft {
  const item = buildDraftRoutineExercise({
    id,
    routine_id: draft.routineId ?? 'draft',
    exercise_id: exercise.id,
    exercise_order: draft.exercises.length,
    target_sets: null,
    target_reps: null,
    target_rpe: null,
    rest_seconds: null,
    timer_enabled: true,
    superset_group: null,
    notes: null,
    created_at: createdAt,
  }, exercise)
  return { ...draft, exercises: [...draft.exercises, item] }
}

function reindex(draft: RoutineDraft, exercises: DraftRoutineExercise[]): RoutineDraft {
  return { ...draft, exercises: exercises.map((item, index) => ({ ...item, exercise_order: index })) }
}

export function moveExercise(draft: RoutineDraft, id: string, direction: -1 | 1) {
  const index = draft.exercises.findIndex((item) => item.id === id)
  const nextIndex = index + direction
  if (index < 0 || nextIndex < 0 || nextIndex >= draft.exercises.length) return draft

  const exercises = [...draft.exercises]
  const [target] = exercises.splice(index, 1)
  exercises.splice(nextIndex, 0, target)
  return reindex(draft, exercises)
}

export function removeExercise(draft: RoutineDraft, id: string) {
  return reindex(draft, draft.exercises.filter((item) => item.id !== id))
}

// Keep settings that the editor does not expose when replacing exercise rows.
export function routineExerciseRow(item: RoutineExercise) {
  return {
    exercise_id: item.exercise_id,
    target_sets: item.target_sets,
    target_reps: item.target_reps,
    notes: item.notes,
    target_rpe: item.target_rpe,
    rest_seconds: item.rest_seconds,
    timer_enabled: item.timer_enabled,
    superset_group: item.superset_group,
  }
}

export function draftExerciseRow(item: DraftRoutineExercise) {
  const rpe = item.targetRpe.trim().replace(/^@\s*/, '')
  const effort = Number(rpe)
  return {
    ...routineExerciseRow(item),
    target_reps: formatRoutineTarget({ minReps: item.minReps, maxReps: item.maxReps, rpe }),
    target_rpe: effort >= 1 && effort <= 10 ? effort : null,
  }
}
