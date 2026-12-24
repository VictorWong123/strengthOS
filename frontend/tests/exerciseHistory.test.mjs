import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/exerciseHistory.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
})
const { buildExerciseHistories } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

function workout(id, completed_at) {
  return { id, name: 'Push Day', completed_at }
}
function block(id, exercise_order, exercise_id = 'bench') {
  return { id, exercise_order, exercise_id }
}
function set(set_order, weight, reps, is_completed = true) {
  return { set_order, weight, reps, is_completed }
}

const workouts = [
  workout('am', '2026-12-24T10:00:00Z'),
  workout('active', null),
  workout('pm', '2026-12-24T16:00:00Z'),
  workout('planned', '2026-12-23T10:00:00Z'),
]
const blocks = new Map([
  ['active', [block('in-progress', 0)]],
  ['pm', [block('repeat', 2), block('unrelated', 1, 'squat'), block('first', 0)]],
  ['am', [block('earlier', 0)]],
  ['planned', [block('unchecked', 0)]],
])
const sets = new Map([
  ['in-progress', [set(0, 215, 1)]],
  ['first', [set(2, 180, 3, false), set(1, 195, 1), set(0, 152.25, 5)]],
  ['unrelated', [set(0, 230, 4)]],
  ['repeat', [set(0, 165, 5)]],
  ['earlier', [set(0, null, 10), set(1, 0, 7), set(2, 45, null)]],
  ['unchecked', [set(0, 205, 1, false)]],
])

const { histories, previousSets } = buildExerciseHistories(workouts, blocks, sets)
const sessions = histories.get('bench')
assert.deepEqual(previousSets.get('bench'), sessions[0].sets)
assert.deepEqual(previousSets.get('squat'), [set(0, 230, 4)])
assert.deepEqual(sessions.map((session) => session.workoutId), ['pm', 'am'])
assert.equal(sessions[0].completedAt, '2026-12-24T16:00:00Z')
assert.deepEqual(sessions[0].sets, [set(0, 152.25, 5), set(1, 195, 1), set(0, 165, 5)])
assert.deepEqual(sessions[1].sets, sets.get('earlier'))
assert.equal(sets.get('first')[0].set_order, 2, 'history must not reorder the workout logger')
assert.equal(histories.has('unlogged'), false)

const longHistory = Array.from({ length: 87 }, (_, i) => set(i, i + 1, 5))
sets.set('earlier', longHistory)
assert.deepEqual(buildExerciseHistories(workouts, blocks, sets).histories.get('bench')[1].sets, longHistory)
console.log('exercise history tests passed')
