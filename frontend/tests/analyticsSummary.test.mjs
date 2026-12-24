import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/analyticsSummary.ts', import.meta.url), 'utf8')
const transpiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText
const moduleUrl = `data:text/javascript;base64,${Buffer.from(transpiled).toString('base64')}`
const { buildAnalyticsSummary } = await import(moduleUrl)

const exercise = (id, name, primary_muscle) => ({ id, name, primary_muscle })
const workout = (id, started_at) => ({ id, started_at, completed_at: started_at })
const workoutExercise = (id, workout_id, exercise_id) => ({ id, workout_id, exercise_id })
const set = (workout_exercise_id, weight, reps) => ({ workout_exercise_id, weight, reps, is_completed: true })

const now = new Date('2026-12-20T12:00:00Z')
const history = [
  ['2025-01-01', 300], ['2026-02-10', 270], ['2026-08-01', 250],
  ['2026-10-15', 240], ['2026-12-10', 220], ['2026-12-18', 210.5],
  ['2026-12-19', 210.5], ['2027-01-01', 350],
]
const data = {
  exercises: [exercise('bench', 'Bench Press', 'Chest'), exercise('row', 'Barbell Row', 'Back')],
  workouts: history.map(([date]) => workout(date, date + 'T12:00:00Z')),
  workoutExercises: [...history.map(([date]) => workoutExercise(date, date, 'bench')), workoutExercise('row', '2026-12-18', 'row')],
  sets: [...history.map(([date, weight]) => set(date, weight, 1)), set('2026-12-18', 100, 10), set('row', 100, 10)],
}

for (const [days, expected] of [[7, 210.5], [30, 220], [90, 240], [180, 250], [365, 270], [null, 300]]) {
  const { personalRecords } = buildAnalyticsSummary(data, days, now)
  assert.equal(personalRecords.length, 2)
  assert.equal(personalRecords.find((record) => record.exerciseId === 'bench').weight, expected)
}
const week = buildAnalyticsSummary(data, 7, now)
assert.equal(week.personalRecords.find((record) => record.exerciseId === 'bench').date.toISOString(), '2026-12-18T12:00:00.000Z')
assert.deepEqual(week.muscleGroups.map((group) => [group.muscle, group.percentage]), [['Chest', 59], ['Back', 41]])

// Logging a set in an active workout must not change records or training volume.
const session = { ...workout('current', now.toISOString()), completed_at: null }
const withSession = {
  ...data,
  workouts: [...data.workouts, session],
  workoutExercises: [...data.workoutExercises, workoutExercise('current-bench', 'current', 'bench')],
  sets: [...data.sets, set('current-bench', 250, 8)],
}
assert.deepEqual(buildAnalyticsSummary(withSession, 7, now), week)
session.completed_at = now.toISOString()
assert.equal(buildAnalyticsSummary(withSession, 7, now).personalRecords[0].weight, 250)
console.log('analytics summary tests passed')
