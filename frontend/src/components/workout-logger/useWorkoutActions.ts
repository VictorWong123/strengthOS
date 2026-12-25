import { supabase } from '../../lib/supabase'
import { WORKOUT_COLUMNS, WORKOUT_EXERCISE_COLUMNS, WORKOUT_SET_COLUMNS } from '../../lib/trainingQueries'
import type { Exercise, Routine, Workout, WorkoutExercise, WorkoutSet } from '../../lib/types'
import { routineSetRows } from '../../lib/workoutSets'
import type { ActionContext } from '../session/actionContext'
import type { WorkoutHistory } from '../session/useWorkoutHistory'
import { useWorkoutRest } from './useWorkoutRest'
import { useWorkoutEdits } from './useWorkoutEdits'
import { useWorkoutWrites } from './useWorkoutWrites'

export function useWorkoutActions(context: ActionContext, history: WorkoutHistory, afterWorkout: () => Promise<void>) {
  const { userId, data: training, navigate, setStatus, reportError } = context
  const {
    workoutExercisesByWorkoutId, routineExercisesByRoutineId,
    setWorkouts, setWorkoutExercises, setSets,
  } = training
  const { activeWorkout, activeWorkoutExercises, previousSetsByExerciseId } = history
  const rest = useWorkoutRest(activeWorkout?.id)
  const writes = useWorkoutWrites(reportError)
  const edits = useWorkoutEdits(training, previousSetsByExerciseId, writes.run)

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

    let added = false
    await writes.run(async () => {
      const { data } = await supabase.from('workout_exercises')
        .insert({
          workout_id: workout.id,
          exercise_id: exercise.id,
          exercise_order: workoutExercisesByWorkoutId.get(workout.id)?.length ?? 0,
        })
        .select(WORKOUT_EXERCISE_COLUMNS)
        .single()
        .throwOnError()

      const item = data as WorkoutExercise
      setWorkoutExercises((current) => [...current, item])
      added = true
      setStatus(null)
      await edits.insertSet(item.id, exercise.id)
    })

    // If only the first set failed, the exercise is already in the workout.
    if (added) navigate('/workout/active')
    return added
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

    const linked = insertPayload.map((row) => ({ ...row, source_routine_id: routine.id }))
    const inserted = await supabase.from('workout_exercises').insert(linked).select(WORKOUT_EXERCISE_COLUMNS)
    // An older PostgREST schema cache rejects the new column before any write.
    // Only retry that specific rejection, never an ambiguous network failure.
    const { data, error } = inserted.error?.code === 'PGRST204' && inserted.error.message.includes('source_routine_id')
      ? await supabase.from('workout_exercises').insert(insertPayload).select(WORKOUT_EXERCISE_COLUMNS)
      : inserted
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
    // Use the same clock as the quest cutoffs, even if a device runs fast.
    const { data } = await supabase.from('workouts')
      .update({ completed_at: 'now' }).eq('id', activeWorkout.id).select('completed_at').single().throwOnError()

    setWorkouts((current) => current.map((workout) =>
      workout.id === activeWorkout.id ? { ...workout, completed_at: data.completed_at } : workout,
    ))
    setStatus(null)
    navigate('/workout')
    void afterWorkout()
  }

  async function discardWorkout() {
    if (!activeWorkout) return
    const workoutId = activeWorkout.id
    await supabase.from('workouts').delete().eq('id', workoutId).throwOnError()
    const exerciseIds = new Set(activeWorkoutExercises.map((item) => item.id))
    setWorkouts((current) => current.filter((workout) => workout.id !== workoutId))
    setWorkoutExercises((current) => current.filter((item) => item.workout_id !== workoutId))
    setSets((current) => current.filter((set) => !exerciseIds.has(set.workout_exercise_id)))
    setStatus(null)
    navigate('/workout')
  }

  return {
    startEmptyWorkout, startRoutineWorkout, addExerciseToWorkout,
    logger: {
      ...edits.logger,
      rest,
      isClosing: writes.isClosing,
      writeFailure: writes.writeFailure,
      onCreateWorkout: startEmptyWorkout,
      onFinishWorkout: () => writes.close(finishWorkout),
      onDiscardWorkout: () => writes.close(discardWorkout),
    },
  }
}
