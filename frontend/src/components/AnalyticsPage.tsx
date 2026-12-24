import { useEffect, useMemo, useState } from 'react'
import { buildAnalyticsSummary, isLiftSet } from '../lib/analyticsSummary'
import { groupBy } from '../lib/collections'
import { formatNumber } from '../lib/formatters'
import type { Exercise, Workout, WorkoutExercise, WorkoutSet } from '../lib/types'
import { measureLifts } from '../lib/workoutRecords'
import { AnalyticsOverview } from './AnalyticsOverview'
import { MaxWeightProgressChart } from './charts/MaxWeightProgressChart'
import type { ExerciseSession } from './charts/types'
import { VolumeProgressChart } from './charts/VolumeProgressChart'
import { WorkoutHeatmap } from './charts/WorkoutHeatmap'
import { MetricCard, Select } from './ui'

type AnalyticsPageProps = {
  exercises: Exercise[]
  workouts: Workout[]
  workoutExercises: WorkoutExercise[]
  sets: WorkoutSet[]
}

export function AnalyticsPage({ exercises, workouts, workoutExercises, sets }: AnalyticsPageProps) {
  const [selectedExerciseId, setSelectedExerciseId] = useState('')
  const [insightsPeriodDays, setInsightsPeriodDays] = useState<number | null>(30)

  const workoutById = useMemo(() => new Map(workouts.map((workout) => [workout.id, workout])), [workouts])
  const setsByWorkoutExerciseId = useMemo(() => groupBy(sets, (set) => set.workout_exercise_id), [sets])

  const workoutDates = useMemo(
    () => workouts.map((workout) => workout.completed_at).filter((date) => date !== null),
    [workouts],
  )
  const insights = useMemo(
    () => buildAnalyticsSummary({ exercises, workouts, workoutExercises, sets }, insightsPeriodDays),
    [exercises, insightsPeriodDays, sets, workouts, workoutExercises],
  )

  const exercisesWithHistory = useMemo(() => {
    const ids = new Set<string>()
    for (const item of workoutExercises) {
      const workout = workoutById.get(item.workout_id)
      const itemSets = setsByWorkoutExerciseId.get(item.id) ?? []
      if (workout?.completed_at && itemSets.some(isLiftSet)) ids.add(item.exercise_id)
    }

    return exercises
      .filter((exercise) => ids.has(exercise.id))
      .sort((left, right) => left.name.localeCompare(right.name))
  }, [exercises, setsByWorkoutExerciseId, workoutById, workoutExercises])

  useEffect(() => {
    if (selectedExerciseId && exercisesWithHistory.some((exercise) => exercise.id === selectedExerciseId)) return
    setSelectedExerciseId(exercisesWithHistory[0]?.id ?? '')
  }, [exercisesWithHistory, selectedExerciseId])

  const sessions = useMemo(() => {
    if (!selectedExerciseId) return []

    return workoutExercises
      .filter((item) => item.exercise_id === selectedExerciseId)
      .map((item): ExerciseSession | null => {
        const workout = workoutById.get(item.workout_id)
        if (!workout?.completed_at) return null

        const lifts = measureLifts(setsByWorkoutExerciseId.get(item.id) ?? [])
        if (!lifts) return null

        const dateValue = workout.completed_at
        const { volume, maxWeight } = lifts
        return {
          date: new Date(dateValue),
          label: new Date(dateValue).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
          volume,
          maxWeight,
        }
      })
      .filter((session): session is ExerciseSession => Boolean(session))
      .sort((left, right) => left.date.getTime() - right.date.getTime())
  }, [selectedExerciseId, setsByWorkoutExerciseId, workoutById, workoutExercises])

  const bestVolume = sessions.reduce<ExerciseSession | null>((best, session) => (!best || session.volume > best.volume ? session : best), null)
  const bestMaxWeight = sessions.reduce<ExerciseSession | null>((best, session) => (!best || session.maxWeight > best.maxWeight ? session : best), null)

  return (
    <div className="space-y-6">
      <WorkoutHeatmap dates={workoutDates} />
      <AnalyticsOverview
        periodDays={insightsPeriodDays}
        personalRecords={insights.personalRecords}
        muscleGroups={insights.muscleGroups}
        onPeriodChange={setInsightsPeriodDays}
      />

      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">Exercise progress</h2>
        {exercisesWithHistory.length ? (
          <>
            <Select value={selectedExerciseId} onChange={(event) => setSelectedExerciseId(event.target.value)} aria-label="Exercise">
              {exercisesWithHistory.map((exercise) => (
                <option key={exercise.id} value={exercise.id}>
                  {exercise.name}
                </option>
              ))}
            </Select>

            <div className="grid grid-cols-2 gap-3">
              <MetricCard
                label="Best volume (lb)"
                value={bestVolume ? formatNumber(bestVolume.volume) : '0'}
                detail={bestVolume?.label ?? 'No data'}
                valueClassName="text-2xl"
              />
              <MetricCard
                label="Max weight"
                value={bestMaxWeight ? formatWeight(bestMaxWeight.maxWeight) : '0 lb'}
                detail={bestMaxWeight?.label ?? 'No data'}
                valueClassName="text-2xl"
              />
            </div>

            <VolumeProgressChart sessions={sessions} />
            <MaxWeightProgressChart sessions={sessions} />
          </>
        ) : (
          <p className="text-sm text-text-secondary">Log a set with weight and reps to see your progress.</p>
        )}
      </section>
    </div>
  )
}

function formatWeight(value: number) {
  return `${formatNumber(value)} lb`
}
