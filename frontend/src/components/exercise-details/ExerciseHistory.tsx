// The full list of completed workout sessions for this exercise.
import type { ExerciseHistorySession } from '../../lib/exerciseHistory'
import { ExerciseHistoryWorkout } from './ExerciseHistoryWorkout'

type Props = {
  sessions: ExerciseHistorySession[]
  isLoading: boolean
  hasError: boolean
}

export function ExerciseHistory({ sessions, isLoading, hasError }: Props) {
  return (
    <section aria-label="Workout history" aria-busy={isLoading}>
      <h3 className="mb-3 font-semibold">Workout history</h3>
      {sessions.length ? (
        <div className="space-y-4">
          {sessions.map((session) => <ExerciseHistoryWorkout key={session.workoutId} session={session} />)}
        </div>
      ) : (
        <p className="text-sm text-text-secondary" role="status">
          {isLoading ? 'Loading workouts…' : hasError ? 'Could not load workout history.' : 'No completed sets for this exercise yet.'}
        </p>
      )}
    </section>
  )
}
