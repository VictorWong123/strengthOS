import { useEffect, useMemo, useState } from 'react'
import { groupBy } from '../../lib/collections'
import { loadExerciseCatalog } from '../../lib/exerciseCatalog'
import { supabase } from '../../lib/supabase'
import {
  loadWorkoutExercises, loadWorkouts, loadWorkoutSets, ROUTINE_COLUMNS, ROUTINE_EXERCISE_COLUMNS,
} from '../../lib/trainingQueries'
import type { Exercise, Routine, RoutineExercise, Workout, WorkoutExercise, WorkoutSet } from '../../lib/types'
import { useRoutineOrder } from '../routines/useRoutineOrder'

// Owned by the keyed session so switching tabs doesn't refetch data or lose edits.
export function useTrainingData(userId: string) {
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
    void loadData(true)
  }, [userId])

  async function loadData(showLoading: boolean) {
    if (showLoading) setIsInitialLoading(true)
    setLoadError(null)

    const [
      { data: exerciseRows, error: exerciseError },
      { data: workoutRows, error: workoutError },
      { data: routineRows, error: routineError },
    ] = await Promise.all([
      loadExerciseCatalog(supabase),
      loadWorkouts(supabase, userId),
      supabase.from('routines').select(ROUTINE_COLUMNS).order('created_at', { ascending: false }),
    ])

    const loadFailure = exerciseError ?? workoutError ?? routineError
    if (loadFailure) {
      setLoadError(loadFailure.message)
      setIsInitialLoading(false)
      return
    }

    const loadedExercises = exerciseRows ?? []
    const loadedWorkouts = workoutRows ?? []
    const loadedRoutines = (routineRows ?? []) as Routine[]

    setExercises(loadedExercises)
    setWorkouts(loadedWorkouts)
    setRoutines(loadedRoutines)

    const [workoutChildrenLoaded, routineChildrenLoaded] = await Promise.all([
      loadWorkoutChildren(loadedWorkouts),
      loadRoutineChildren(loadedRoutines),
    ])

    if (workoutChildrenLoaded && routineChildrenLoaded) {
      reconcileOrder(loadedRoutines.map((routine) => routine.id))
    }

    setIsInitialLoading(false)
  }

  async function loadWorkoutChildren(loadedWorkouts: Workout[]) {
    const exercises = await loadWorkoutExercises(supabase, loadedWorkouts)
    if (exercises.error) {
      setLoadError(exercises.error.message)
      return false
    }
    setWorkoutExercises(exercises.data)

    const sets = await loadWorkoutSets(supabase, exercises.data)
    if (sets.error) {
      setLoadError(sets.error.message)
      return false
    }
    setSets(sets.data)
    return true
  }

  async function loadRoutineChildren(loadedRoutines: Routine[]): Promise<boolean> {
    const routineIds = loadedRoutines.map((routine) => routine.id)
    if (!routineIds.length) {
      setRoutineExercises([])
      return true
    }

    const { data, error } = await supabase
      .from('routine_exercises')
      .select(ROUTINE_EXERCISE_COLUMNS)
      .in('routine_id', routineIds)
      .order('exercise_order')

    if (error) {
      setLoadError(error.message)
      return false
    }

    setRoutineExercises((data ?? []) as RoutineExercise[])
    return true
  }

  return {
    isInitialLoading, loadError, loadData,
    exercises, exerciseById,
    workouts, setWorkouts, workoutExercises, setWorkoutExercises, sets, setSets,
    workoutExercisesByWorkoutId, setsByWorkoutExerciseId,
    routines, setRoutines, routineById, setRoutineExercises, routineExercisesByRoutineId,
    routineOrder, updateOrder,
  }
}

export type TrainingData = ReturnType<typeof useTrainingData>
