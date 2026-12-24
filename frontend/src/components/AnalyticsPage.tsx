import { useEffect, useMemo, useState } from 'react'
import { MaxWeightProgressChart } from './charts/MaxWeightProgressChart'
import { VolumeProgressChart } from './charts/VolumeProgressChart'
import { WorkoutHeatmap } from './charts/WorkoutHeatmap'
import { AnalyticsOverview } from './AnalyticsOverview'
import type { ExerciseSession } from './charts/types'
import { MetricCard, Select } from './ui'
import { buildAnalyticsSummary } from '../lib/analyticsSummary'
import type { Exercise, Workout, WorkoutExercise, WorkoutSet } from '../lib/types'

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

        const itemSets = (setsByWorkoutExerciseId.get(item.id) ?? []).filter(isLiftSet)
        if (!itemSets.length) return null

        const dateValue = workout.completed_at
        const volume = itemSets.reduce((total, set) => total + (set.weight ?? 0) * (set.reps ?? 0), 0)
        const maxWeight = Math.max(...itemSets.map((set) => set.weight ?? 0))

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

function groupBy<T>(items: T[], getKey: (item: T) => string) {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const key = getKey(item)
    map.set(key, [...(map.get(key) ?? []), item])
  }
  return map
}

function isLiftSet(set: WorkoutSet) {
  return Boolean(set.is_completed && set.weight && set.reps)
}

function formatNumber(value: number) {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value)
}

function formatWeight(value: number) {
  return `${formatNumber(value)} lb`
}
