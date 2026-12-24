import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/quests.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
})
const { nextGoal, progressCount, nextReset, periodDates, tryOn, questSummary } =
  await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

const weekly = {
  start: '2026-03-08T00:00:00-05:00',
  end: '2026-03-15T00:00:00-04:00',
  workouts: 3,
  goals: [
    { target: 3, points: 30, earned: true },
    { target: 5, points: 50, earned: false },
  ],
}
const monthly = { end: '2026-04-01T00:00:00-04:00' }
assert.equal(nextGoal(weekly).target, 5)
assert.equal(progressCount(weekly, nextGoal(weekly)), 3)
assert.equal(progressCount({ ...weekly, workouts: 0 }, weekly.goals[0]), 3, 'earned milestones stay filled')
assert.equal(progressCount({ ...weekly, workouts: 10 }, weekly.goals[1]), 5)
assert.equal(nextGoal({ ...weekly, goals: weekly.goals.map((g) => ({ ...g, earned: true })) }), undefined)
assert.equal(nextReset({ weekly, monthly }), Date.parse(weekly.end))
assert.equal(nextReset({ weekly: { end: '2026-04-05T00:00:00-04:00' }, monthly }), Date.parse(monthly.end))
assert.match(periodDates(weekly, 'America/New_York'), /8.*14/, 'the last displayed day is Saturday through DST')

const mixed = {
  weekly,
  monthly: { workouts: 3, goals: [{ target: 4, earned: false }, { target: 12, earned: false }] },
}
assert.deepEqual(questSummary(mixed), { completed: 1, total: 4, remaining: 1 })
const finished = { ...weekly, goals: weekly.goals.map((g) => ({ ...g, earned: true })) }
assert.deepEqual(questSummary({ weekly: finished, monthly: finished }), { completed: 4, total: 4, remaining: null })
assert.equal(periodDates(weekly, 'Unknown/Zone'), '')

const outfit = Object.freeze({ top: 'tank', bottom: 'jeans' })
assert.deepEqual(tryOn(outfit, 'tee'), { top: 'tee', bottom: 'jeans' })
assert.deepEqual(tryOn(outfit, 'joggers'), { top: 'tank', bottom: 'joggers' })
assert.deepEqual(tryOn(tryOn(outfit, 'tee'), 'tank'), outfit)
console.log('quest progress, dates and wardrobe tests passed')
