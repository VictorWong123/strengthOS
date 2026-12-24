import { supabase } from '../../lib/supabase'
import { WORKOUT_COLUMNS, WORKOUT_EXERCISE_COLUMNS, WORKOUT_SET_COLUMNS } from '../../lib/trainingQueries'
import type { Exercise, Routine, Workout, WorkoutExercise, WorkoutSet } from '../../lib/types'
import { routineSetRows } from '../../lib/workoutSets'
import type { ActionContext } from '../session/actionContext'
import type { WorkoutHistory } from '../session/useWorkoutHistory'
import { useWorkoutRest } from './useWorkoutRest'
import { workoutEdits } from './workoutEdits'

export function useWorkoutActions(context: ActionContext, history: WorkoutHistory, afterWorkout: () => Promise<void>) {
  const { userId, data: training, navigate, setStatus, reportError } = context
  const {
    workoutExercisesByWorkoutId, routineExercisesByRoutineId,
    sets, setWorkouts, setWorkoutExercises, setSets,
  } = training
  const { activeWorkout, activeWorkoutExercises, previousSetsByExerciseId } = history
  const rest = useWorkoutRest(activeWorkout?.id)
  const { addSet, updateSet, deleteSet, updateWorkout } = workoutEdits(context, previousSetsByExerciseId)

  async function createWorkout(name = 'Workout'): Promise<Workout | null> {
    const { data, error } = await supabase
      .from('workouts')
      .insert({ user_id: userId, name })
      .select(WORKOUT_COLUMNS)
      .single()

    if (error) {
      reportError(error)
      return null
    }

    const workout = data as Workout
    setWorkouts((current) => [workout, ...current])
    return workout
  }

  async function startEmptyWorkout() {
    const workout = activeWorkout ?? (await createWorkout('Workout'))
    if (!workout) return
    navigate('/workout/active')
  }

  async function addExerciseToWorkout(exercise: Exercise) {
    const workout = activeWorkout ?? (await createWorkout('Workout'))
    if (!workout) return false

    const { data, error } = await supabase
      .from('workout_exercises')
      .insert({
        workout_id: workout.id,
        exercise_id: exercise.id,
        exercise_order: workoutExercisesByWorkoutId.get(workout.id)?.length ?? 0,
      })
      .select(WORKOUT_EXERCISE_COLUMNS)
      .single()

    if (error) {
      reportError(error)
      return false
    }

    const workoutExercise = data as WorkoutExercise
    setWorkoutExercises((current) => [...current, workoutExercise])
    setStatus(null)
    await addSet(workoutExercise.id, exercise.id)

    navigate('/workout/active')
    return true
  }

  async function startRoutineWorkout(routine: Routine) {
    const templateExercises = routineExercisesByRoutineId.get(routine.id) ?? []
    if (!templateExercises.length) {
      setStatus({ tone: 'warning', message: 'Add exercises to the routine before starting it.' })
      return
    }

    if (activeWorkout && activeWorkoutExercises.length) {
      setStatus({ tone: 'warning', message: 'An active workout is already in progress.' })
      navigate('/workout/active')
      return
    }

    const workout = activeWorkout ?? (await createWorkout(routine.name))
    if (!workout) return

    const baseOrder = workoutExercisesByWorkoutId.get(workout.id)?.length ?? 0
    const insertPayload = templateExercises.map((item, index) => ({
      workout_id: workout.id,
      exercise_id: item.exercise_id,
      exercise_order: baseOrder + index,
    }))

    const { data, error } = await supabase.from('workout_exercises').insert(insertPayload).select(WORKOUT_EXERCISE_COLUMNS)
    if (error) {
      reportError(error)
      return
    }

    const insertedWorkoutExercises = ((data ?? []) as WorkoutExercise[]).sort((left, right) => left.exercise_order - right.exercise_order)
    setWorkoutExercises((current) => [...current, ...insertedWorkoutExercises])

    const setPayload = routineSetRows(insertedWorkoutExercises, templateExercises, previousSetsByExerciseId)

    if (setPayload.length) {
      const { data: insertedSets, error: setError } = await supabase.from('workout_sets').insert(setPayload).select(WORKOUT_SET_COLUMNS)
      if (setError) {
        reportError(setError)
        return
      }
      setSets((current) => [...current, ...((insertedSets ?? []) as WorkoutSet[])])
    }

    setStatus(null)
    navigate('/workout/active')
  }

  async function finishWorkout() {
    if (!activeWorkout) return
    const completedAt = new Date().toISOString()
    const previous = activeWorkout
    setWorkouts((current) => current.map((candidate) => (candidate.id === activeWorkout.id ? { ...candidate, completed_at: completedAt } : candidate)))

    // Use the same clock as the quest cutoffs, even if a device runs fast.
    const { data, error } = await supabase.from('workouts')
      .update({ completed_at: 'now' }).eq('id', activeWorkout.id).select('completed_at').single()
    if (error) {
      setWorkouts((current) => current.map((candidate) => (candidate.id === previous.id ? previous : candidate)))
      reportError(error)
      return
    }

    setWorkouts((current) => current.map((workout) =>
      workout.id === previous.id ? { ...workout, completed_at: data.completed_at } : workout,
    ))
    setStatus(null)
    navigate('/workout')
    void afterWorkout()
  }

  async function discardWorkout() {
    if (!activeWorkout) return

    const workoutId = activeWorkout.id
    const removedWorkoutExercises = activeWorkoutExercises
    const removedWorkoutExerciseIds = new Set(removedWorkoutExercises.map((item) => item.id))
    const previousWorkout = activeWorkout
    const previousSets = sets

    setWorkouts((current) => current.filter((workout) => workout.id !== workoutId))
    setWorkoutExercises((current) => current.filter((item) => item.workout_id !== workoutId))
    setSets((current) => current.filter((set) => !removedWorkoutExerciseIds.has(set.workout_exercise_id)))

    const { error } = await supabase.from('workouts').delete().eq('id', workoutId)
    if (error) {
      setWorkouts((current) => [previousWorkout, ...current])
      setWorkoutExercises((current) => [...current, ...removedWorkoutExercises])
      setSets(previousSets)
      reportError(error)
      return
    }

    setStatus(null)
    navigate('/workout')
  }

  return {
    startEmptyWorkout, startRoutineWorkout, addExerciseToWorkout,
    logger: {
      rest,
      onCreateWorkout: startEmptyWorkout,
      onAddSet: addSet,
      onUpdateSet: updateSet,
      onDeleteSet: deleteSet,
      onFinishWorkout: finishWorkout,
      onDiscardWorkout: discardWorkout,
      onUpdateWorkout: updateWorkout,
    },
  }
}
