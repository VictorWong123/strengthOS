import { useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { WORKOUT_SET_COLUMNS } from '../../lib/trainingQueries'
import type { Workout, WorkoutSet } from '../../lib/types'
import { ActiveWorkoutPage } from '../ActiveWorkoutPage'
import { AnalyticsRoutePage } from '../AnalyticsRoutePage'
import { ExercisesPage } from '../ExercisesPage'
import { HomePage } from '../HomePage'
import { ProfilePage } from '../ProfilePage'
import { RoutineEditorPage } from '../RoutineEditorPage'
import { WorkoutPage } from '../WorkoutPage'
import { QuestReceipt } from '../quests/QuestReceipt'
import { useQuests } from '../quests/useQuests'
import { RoutineDialogs } from '../routines/RoutineDialogs'
import { useRoutineEditor } from '../routines/useRoutineEditor'
import { useRoutineList } from '../routines/useRoutineList'
import { AppShell, type StatusMessage } from '../ui'
import { useWorkoutActions } from '../workout-logger/useWorkoutActions'
import { ExerciseDialogs, useExerciseDialogs } from './ExerciseDialogs'
import { SessionBanners } from './SessionBanners'
import { useNavigation } from './useNavigation'
import { useTrainingData } from './useTrainingData'
import { useWorkoutHistory } from './useWorkoutHistory'
import type { ActionContext } from './actionContext'

// Keep cross-tab state at the session boundary. The pages only receive their own data and actions.
export function SessionApp({ session }: { session: Session }) {
  const userId = session.user.id
  const [status, setStatus] = useState<StatusMessage | null>(null)
  const dialogs = useExerciseDialogs()
  const { route, navigate } = useNavigation(closeOverlays)
  const quests = useQuests(route.name)
  const data = useTrainingData(userId)
  const history = useWorkoutHistory(data, quests.data)
  const context: ActionContext = {
    userId, data, navigate, setStatus,
    reportError: (error) => setStatus({ tone: 'danger', message: error.message }),
  }
  const workout = useWorkoutActions(context, history, quests.afterWorkout)
  const editor = useRoutineEditor(context, route)
  const routines = useRoutineList(context, editor.clearRoutineDraft)

  function closeOverlays() {
    dialogs.close()
    routines.closeDialogs()
  }

  function navigateFromShell(path: string) {
    navigate(path === '/workout' && history.activeWorkout ? '/workout/active' : path)
  }

  async function deleteCompletedWorkout(workout: Workout): Promise<string | null> {
    if (workout.user_id !== userId || !workout.completed_at) return 'Only your completed workouts can be deleted.'

    const { data: deleted, error } = await supabase
      .from('workouts')
      .delete()
      .eq('id', workout.id)
      .eq('user_id', userId)
      .not('completed_at', 'is', null)
      .select('id')
      .maybeSingle()

    if (error) return error.message
    if (!deleted) return 'Workout was not found or could not be deleted.'

    const workoutExerciseIds = new Set(
      data.workoutExercises.filter((item) => item.workout_id === workout.id).map((item) => item.id),
    )
    data.setWorkouts((items) => items.filter((item) => item.id !== workout.id))
    data.setWorkoutExercises((items) => items.filter((item) => item.workout_id !== workout.id))
    data.setSets((items) => items.filter((item) => !workoutExerciseIds.has(item.workout_exercise_id)))
    quests.retry()
    return null
  }

  async function updateCompletedWorkoutSet(
    workout: Workout,
    set: WorkoutSet,
    patch: Partial<Pick<WorkoutSet, 'weight' | 'reps'>>,
  ): Promise<string | null> {
    if (workout.user_id !== userId || !workout.completed_at) {
      return 'Only sets from your completed workouts can be edited.'
    }

    const workoutExercise = data.workoutExercises.find(
      (item) => item.id === set.workout_exercise_id && item.workout_id === workout.id,
    )
    if (!workoutExercise) return 'Set was not found in this workout.'

    const updates: Partial<Pick<WorkoutSet, 'weight' | 'reps'>> = {}
    if ('weight' in patch && patch.weight !== set.weight) updates.weight = patch.weight
    if ('reps' in patch && patch.reps !== set.reps) updates.reps = patch.reps
    if (!Object.keys(updates).length) return null

    const { data: updated, error } = await supabase
      .from('workout_sets')
      .update(updates)
      .eq('id', set.id)
      .eq('workout_exercise_id', workoutExercise.id)
      .select(WORKOUT_SET_COLUMNS)
      .maybeSingle()

    if (error) return error.message
    if (!updated) return 'Set was not found or could not be updated.'

    data.setSets((items) => items.map((item) => item.id === updated.id ? updated as WorkoutSet : item))
    quests.retry()
    return null
  }

  const banners = <SessionBanners status={status} onDismiss={() => setStatus(null)} />
  const loading = {
    isLoading: data.isInitialLoading,
    loadError: data.loadError,
    onRetry: () => void data.loadData(),
  }

  return (
    <AppShell currentPath={route.pathname} onNavigate={navigateFromShell}>
      {renderPage()}
      <ExerciseDialogs
        dialogs={dialogs}
        exercises={data.exercises}
        histories={history.histories}
        isLoading={data.isInitialLoading}
        hasError={Boolean(data.loadError)}
        editingRoutine={route.name === 'routine-new' || route.name === 'routine-edit'}
        addToRoutine={editor.addExercise}
        addToWorkout={workout.addExerciseToWorkout}
      />
      <RoutineDialogs {...routines.dialogs} />
    </AppShell>
  )

  function renderPage() {
    switch (route.name) {
      case 'home':
        return (
          <HomePage
            banners={banners}
            completedWorkouts={history.completedWorkouts}
            workoutExercisesByWorkoutId={data.workoutExercisesByWorkoutId}
            setsByWorkoutExerciseId={data.setsByWorkoutExerciseId}
            exerciseById={data.exerciseById}
            weeklySummary={history.weeklySummary}
            quests={quests}
            onOpenProfile={() => navigate('/profile')}
            onDeleteWorkout={deleteCompletedWorkout}
            onUpdateWorkoutSet={updateCompletedWorkoutSet}
          />
        )
      case 'workout':
        return (
          <WorkoutPage
            banners={
              <>
                {banners}
                {quests.receipt ? (
                  <QuestReceipt
                    state={quests.receipt}
                    onView={() => {
                      navigate('/')
                      quests.setDetailsOpen(true)
                    }}
                  />
                ) : null}
              </>
            }
            {...loading}
            {...routines.listProps}
            onNavigate={navigate}
            onStartEmptyWorkout={workout.startEmptyWorkout}
            onStartRoutine={workout.startRoutineWorkout}
          />
        )
      case 'active-workout':
        return (
          <ActiveWorkoutPage
            banners={banners}
            isLoading={data.isInitialLoading}
            workout={history.activeWorkout}
            workoutExercises={history.activeWorkoutExercises}
            sets={history.activeWorkoutSets}
            exerciseById={data.exerciseById}
            previousSetsByExerciseId={history.previousSetsByExerciseId}
            historicalRecordsByExerciseId={history.historicalRecordsByExerciseId}
            onOpenExercisePicker={() => dialogs.setPicker('workout')}
            onOpenExerciseDetails={(exercise) => dialogs.showDetails(exercise, 'active-workout')}
            {...workout.logger}
          />
        )
      case 'analytics':
        return (
          <AnalyticsRoutePage
            banners={banners}
            exercises={data.exercises}
            workouts={history.completedWorkouts}
            workoutExercises={data.workoutExercises}
            sets={data.sets}
            {...loading}
          />
        )
      case 'routine-new':
      case 'routine-edit':
        return (
          <RoutineEditorPage
            mode={route.name === 'routine-new' ? 'new' : 'edit'}
            banners={banners}
            onAddExercise={() => dialogs.setPicker('routine')}
            {...editor.editorProps}
          />
        )
      case 'exercises':
        return (
          <ExercisesPage
            banners={banners}
            exercises={data.exercises}
            onBack={() => navigate('/workout')}
            onSelect={workout.addExerciseToWorkout}
            onOpenDetails={(exercise) => dialogs.showDetails(exercise, 'library')}
            {...loading}
          />
        )
      case 'profile':
        return <ProfilePage session={session} banners={banners} onStatus={setStatus} />
    }
  }
}
