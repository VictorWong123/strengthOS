import { useState } from 'react'
import type { Session } from '@supabase/supabase-js'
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

  const banners = <SessionBanners status={status} onDismiss={() => setStatus(null)} />
  const loading = {
    isLoading: data.isInitialLoading,
    loadError: data.loadError,
    onRetry: () => void data.loadData(true),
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
