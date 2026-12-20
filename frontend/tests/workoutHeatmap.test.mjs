import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/workoutHeatmap.ts', import.meta.url), 'utf8')
const transpiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ES2022,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText
const moduleUrl = `data:text/javascript;base64,${Buffer.from(transpiled).toString('base64')}`
const { buildWorkoutHeatmap } = await import(moduleUrl)

process.env.TZ = 'America/New_York'
const chart = buildWorkoutHeatmap([
  '2023-01-01T12:00:00Z',
  '2024-02-29T18:00:00Z',
  '2024-03-01T02:00:00Z',
  '2024-11-03T06:30:00Z',
  '2024-12-21T12:00:00Z',
], new Date(2024, 11, 20))
const days = chart.months.flatMap((month) => month.days)
assert.equal(chart.workouts, 3)
assert.equal(days.find((day) => day.key === new Date(2024, 10, 3).getTime()).count, 1)
assert.equal(days.length, 364)
assert.equal(days.at(-1).key, new Date(2024, 11, 20).getTime())
assert.equal(days.find((day) => day.key === new Date(2024, 1, 29).getTime()).count, 2)
for (const [index, day] of days.entries()) {
  assert.equal(day.key, new Date(2024, 11, 20 - 363 + index).getTime())
}
for (const month of chart.months) {
  const first = new Date(month.days[0].key)
  assert.equal(month.startRow, first.getDay() + 1)
  if (month !== chart.months[0]) assert.equal(first.getDate(), 1)
  assert.ok(month.days.every((day) => new Date(day.key).getMonth() === first.getMonth()))
}
