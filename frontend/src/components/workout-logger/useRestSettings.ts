import { useEffect, useState } from 'react'
import type { WorkoutRest } from './useWorkoutRest'

const DEFAULT_REST_SECONDS = 90
const REST_TIMER_STORAGE_KEY = 'strengthos:workout-rest-seconds'

type RestTimerTarget =
  | { kind: 'workout' }
  | { kind: 'exercise'; workoutExerciseId: string; exerciseName: string | null }

// The default is a device preference. Per-exercise overrides live with the current workout.
export function useRestSettings(workoutId: string | undefined, rest: WorkoutRest) {
  const [workoutRestSeconds, setWorkoutRestSeconds] = useState(loadWorkoutRestSeconds)
  const [restTimerTarget, setRestTimerTarget] = useState<RestTimerTarget | null>(null)

  useEffect(() => {
    localStorage.setItem(REST_TIMER_STORAGE_KEY, String(workoutRestSeconds))
  }, [workoutRestSeconds])

  useEffect(() => setRestTimerTarget(null), [workoutId])

  const selectedRestSeconds =
    restTimerTarget?.kind === 'exercise'
      ? rest.overrides.get(restTimerTarget.workoutExerciseId) ?? workoutRestSeconds
      : workoutRestSeconds

  function saveRestSeconds(seconds: number) {
    if (restTimerTarget?.kind === 'exercise') {
      rest.setExerciseRest(restTimerTarget.workoutExerciseId, seconds)
    } else {
      setWorkoutRestSeconds(seconds)
    }
    setRestTimerTarget(null)
  }

  return {
    workoutRestSeconds,
    editDefault: () => setRestTimerTarget({ kind: 'workout' }),
    editExercise: (workoutExerciseId: string, exerciseName: string | null) =>
      setRestTimerTarget({ kind: 'exercise', workoutExerciseId, exerciseName }),
    sheetProps: {
      open: restTimerTarget !== null,
      title: restTimerTarget?.kind === 'exercise' ? restTimerTarget.exerciseName ?? 'Exercise rest' : 'Default rest',
      value: selectedRestSeconds,
      onClose: () => setRestTimerTarget(null),
      onSave: saveRestSeconds,
    },
  }
}

function loadWorkoutRestSeconds(): number {
  const stored = localStorage.getItem(REST_TIMER_STORAGE_KEY)
  const parsed = stored ? Number(stored) : DEFAULT_REST_SECONDS
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : DEFAULT_REST_SECONDS
}
