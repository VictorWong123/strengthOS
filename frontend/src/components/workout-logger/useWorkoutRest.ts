// The active session owns rest settings and the deadline, even when the logger is unmounted.
import { useState } from 'react'

type RestState = {
  workoutId: string | undefined
  endAt: number | null
  overrides: ReadonlyMap<string, number>
}

const NO_OVERRIDES: ReadonlyMap<string, number> = new Map()

export function useWorkoutRest(workoutId: string | undefined) {
  const [saved, setSaved] = useState<RestState | null>(null)

  function forWorkout(state: RestState | null): RestState {
    return state && state.workoutId === workoutId
      ? state
      : { workoutId, endAt: null, overrides: NO_OVERRIDES }
  }

  const { endAt, overrides } = forWorkout(saved)

  function setExerciseRest(id: string, seconds: number) {
    setSaved((current) => {
      const rest = forWorkout(current)
      return { ...rest, overrides: new Map(rest.overrides).set(id, seconds) }
    })
  }

  function start(seconds: number) {
    const deadline = Date.now() + seconds * 1000
    setSaved((current) => ({ ...forWorkout(current), endAt: deadline }))
  }

  function clear() {
    // An expired timer must not clear a new countdown started by the next set.
    setSaved((current) => {
      if (!current || current.workoutId !== workoutId || current.endAt !== endAt) return current
      return { ...current, endAt: null }
    })
  }

  return { endAt, overrides, setExerciseRest, start, clear }
}

export type WorkoutRest = ReturnType<typeof useWorkoutRest>
