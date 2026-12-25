import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/quests.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
})
const { goalLabel, reviewQuest, progressCount, nextReset, periodDates, wornItems, questSummary } =
  await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

const weekly = {
  start: '2026-03-08T00:00:00-05:00',
  end: '2026-03-15T00:00:00-04:00',
  reviewedWorkouts: [],
  goals: [
    { metric: 'workouts', target: 1, points: 20, progress: 1, earned: true },
    { metric: 'sets', target: 2, points: 10, progress: 1, earned: false },
    { metric: 'named', target: 1, points: 10, progress: 0, earned: false },
  ],
}
const monthly = {
  end: '2026-04-01T00:00:00-04:00',
  reviewedWorkouts: ['a'],
  goals: [
    { metric: 'weeks', target: 2, points: 50, progress: 1, earned: false },
    { metric: 'reps', target: 24, points: 30, progress: 18, earned: false },
    { metric: 'minutes', target: 30, points: 30, progress: 30, earned: true },
    { metric: 'repeated', target: 2, points: 30, progress: 1, earned: false },
    { metric: 'reviewed', target: 2, points: 30, progress: 1, earned: false },
  ],
}
assert.equal(progressCount(weekly.goals[1]), 1)
assert.equal(progressCount(monthly.goals[1]), 18, 'each goal uses its own unit')
assert.equal(progressCount({ ...monthly.goals[2], progress: 0 }), 30, 'earned goals stay filled')
assert.equal(progressCount({ ...weekly.goals[1], progress: 5 }), 2)
assert.equal(nextReset({ weekly, monthly }), Date.parse(weekly.end))
assert.equal(nextReset({ weekly: { end: '2026-04-05T00:00:00-04:00' }, monthly }), Date.parse(monthly.end))
assert.match(periodDates(weekly, 'America/New_York'), /8.*14/, 'the last displayed day is Saturday through DST')

const finish = (period) => ({ ...period, goals: period.goals.map((g) => ({ ...g, earned: true })) })
assert.deepEqual(questSummary({ weekly, monthly }), { completed: 2, total: 8, hint: 'Check off 2 sets' })
assert.equal(questSummary({ weekly: finish(weekly), monthly }).hint, 'Train in 2 different weeks')
assert.deepEqual(questSummary({ weekly: finish(weekly), monthly: finish(monthly) }),
  { completed: 8, total: 8, hint: 'All quests complete!' })
assert.equal(reviewQuest(null), undefined)
assert.equal(reviewQuest({ weekly, monthly: weekly }), undefined)
assert.deepEqual(reviewQuest({ weekly, monthly }), { goal: monthly.goals[4], workouts: ['a'] })
assert.equal(goalLabel({ metric: 'reviewed', target: 1 }), 'Review a recent workout')
assert.equal(goalLabel(monthly.goals[4]), 'Review 2 recent workouts')
const reviewOnly = {
  weekly: finish(weekly),
  monthly: { ...monthly, goals: monthly.goals.map((goal) => goal.metric === 'reviewed' ? goal : { ...goal, earned: true }) },
}
assert.equal(questSummary(reviewOnly, true).hint, 'Review 2 recent workouts')
assert.equal(questSummary(reviewOnly, false).hint, 'Finish a workout to review it')
assert.equal(questSummary({ weekly, monthly: reviewOnly.monthly }, false).hint, 'Check off 2 sets')
assert.equal(goalLabel({ metric: 'notes', target: 1 }), 'Add a workout note')
assert.equal(goalLabel({ metric: 'named', target: 2 }), 'Name 2 workouts')

// Every metric shipped in the rotation must have a readable label.
const sql = await readFile(new URL('../../supabase/migrations/20261224224645_rotate_workout_quests.sql', import.meta.url), 'utf8')
const pool = [...sql.matchAll(/\('(weekly|monthly)',\s*'\w+', '(\w+)', (\d+), (\d+)\)/g)]
assert.equal(pool.length, 18)
for (const [, , metric, target] of pool) {
  assert.ok(goalLabel({ metric, target: Number(target) }), `missing label for ${metric}`)
}
assert.equal(periodDates(weekly, 'Unknown/Zone'), '')

const inventory = { owned: ['tank', 'tee', 'jeans'], catalog: { joggers: { price: 50 } } }
assert.deepEqual(wornItems({ ...inventory, top: 'tank', bottom: 'jeans' }), [
  { id: 'tank', name: 'Tank top' },
  { id: 'jeans', name: 'Basic jeans' },
])
assert.deepEqual(wornItems({ top: 'tee', bottom: 'joggers' }), [
  { id: 'tee', name: 'Cobalt tee' },
  { id: 'joggers', name: 'Black joggers' },
])
console.log('quest progress, dates and current outfit tests passed')
