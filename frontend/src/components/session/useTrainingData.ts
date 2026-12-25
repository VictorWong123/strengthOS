import { useEffect, useMemo, useRef, useState } from 'react'
import { groupBy } from '../../lib/collections'
import { loadExerciseCatalog } from '../../lib/exerciseCatalog'
import { supabase } from '../../lib/supabase'
import { loadRoutines, loadWorkoutExercises, loadWorkouts, loadWorkoutSets } from '../../lib/trainingQueries'
import type { Exercise, Routine, RoutineExercise, Workout, WorkoutExercise, WorkoutSet } from '../../lib/types'
import { useRoutineOrder } from '../routines/useRoutineOrder'

// Owned by the keyed session so switching tabs doesn't refetch data or lose edits.
export function useTrainingData(userId: string) {
  const activeLoad = useRef<Promise<void> | null>(null)
  const [isInitialLoading, setIsInitialLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [workouts, setWorkouts] = useState<Workout[]>([])
  const [workoutExercises, setWorkoutExercises] = useState<WorkoutExercise[]>([])
  const [sets, setSets] = useState<WorkoutSet[]>([])
  const [routines, setRoutines] = useState<Routine[]>([])
  const [routineExercises, setRoutineExercises] = useState<RoutineExercise[]>([])
  const { routineOrder, reconcileOrder, updateOrder } = useRoutineOrder(userId)

  const exerciseById = useMemo(() => new Map(exercises.map((exercise) => [exercise.id, exercise])), [exercises])
  const routineById = useMemo(() => new Map(routines.map((routine) => [routine.id, routine])), [routines])
  const workoutExercisesByWorkoutId = useMemo(() => groupBy(workoutExercises, (item) => item.workout_id), [workoutExercises])
  const setsByWorkoutExerciseId = useMemo(() => groupBy(sets, (set) => set.workout_exercise_id), [sets])
  const routineExercisesByRoutineId = useMemo(
    () => groupBy(routineExercises, (item) => item.routine_id, (left, right) => left.exercise_order - right.exercise_order),
    [routineExercises],
  )

  useEffect(() => {
    void loadData()
  }, [userId])

  // The session is keyed by account. Concurrent mounts or retries should
  // share one set of paginated reads for this account.
  function loadData() {
    activeLoad.current ??= loadTrainingData()
      .catch((error: unknown) => {
        setLoadError(error instanceof Error ? error.message : 'Couldn’t load training data.')
      })
      .finally(() => {
        activeLoad.current = null
        setIsInitialLoading(false)
      })
    return activeLoad.current
  }

  async function loadTrainingData() {
    setIsInitialLoading(true)
    setLoadError(null)
    const [catalog, history] = await Promise.all([
      loadExerciseCatalog(supabase),
      loadWorkouts(supabase, userId),
      refreshRoutines(),
    ])

    const error = catalog.error ?? history.error
    if (error) {
      setLoadError(error.message)
    } else {
      setExercises(catalog.data ?? [])
      const loadedWorkouts = history.data ?? []
      setWorkouts(loadedWorkouts)
      await loadWorkoutChildren(loadedWorkouts)
    }
  }

  // Routine writes should never refetch over edits to an active workout.
  async function refreshRoutines() {
    const result = await loadRoutines(supabase)
    if (result.error) return setLoadError(result.error.message)
    setRoutines(result.routines)
    setRoutineExercises(result.exercises)
    reconcileOrder(result.routines.map((routine) => routine.id))
  }

  async function loadWorkoutChildren(loadedWorkouts: Workout[]) {
    const exercises = await loadWorkoutExercises(supabase, loadedWorkouts)
    if (exercises.error) {
      setLoadError(exercises.error.message)
      return
    }
    setWorkoutExercises(exercises.data)

    const sets = await loadWorkoutSets(supabase, exercises.data)
    if (sets.error) {
      setLoadError(sets.error.message)
      return
    }
    setSets(sets.data)
  }

  return {
    isInitialLoading, loadError, loadData, refreshRoutines,
    exercises, exerciseById,
    workouts, setWorkouts, workoutExercises, setWorkoutExercises, sets, setSets,
    workoutExercisesByWorkoutId, setsByWorkoutExerciseId,
    routines, setRoutines, routineById, setRoutineExercises, routineExercisesByRoutineId,
    routineOrder, updateOrder,
  }
}

export type TrainingData = ReturnType<typeof useTrainingData>
