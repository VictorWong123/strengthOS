import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/lib/workoutSetNumbers.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
})
const { parseWorkoutSetNumber } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`)

assert.deepEqual(parseWorkoutSetNumber('12.25', 'weight'), { value: 12.25, error: null })
assert.deepEqual(parseWorkoutSetNumber('', 'weight'), { value: null, error: null })
assert.ok(parseWorkoutSetNumber('12.345', 'weight').error)
assert.ok(parseWorkoutSetNumber('1000000', 'weight').error)
assert.deepEqual(parseWorkoutSetNumber('8', 'reps'), { value: 8, error: null })
assert.ok(parseWorkoutSetNumber('8.5', 'reps').error)
assert.ok(parseWorkoutSetNumber('-1', 'reps').error)

console.log('workout set number validation tests passed')
