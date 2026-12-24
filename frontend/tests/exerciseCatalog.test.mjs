import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

async function moduleUrl(name, dependencies = {}) {
  const source = await readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8')
  const result = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  })
  let code = result.outputText
  for (const [path, url] of Object.entries(dependencies)) code = code.replace(`'${path}'`, `'${url}'`)
  return `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
}

const pagesUrl = await moduleUrl('supabasePages')
const { loadExerciseCatalog } = await import(await moduleUrl('exerciseCatalog', { './supabasePages': pagesUrl }))
const { proxyImageUrl, loadProxyImage, directMediaUrl } = await import(await moduleUrl('exerciseMedia'))
const path = '/api/exercise-images/0025?resolution=180'
const rows = Array.from({ length: 1402 }, (_, i) => ({
  id: String(i), source: 'exercisedb', external_id: String(i + 5000), user_id: null,
  is_custom: false, instructions: ['First', 'Last'], image_url: null, thumbnail_url: null,
}))
Object.assign(rows[0], {
  source: 'seed', external_id: 'seed-barbell-bench-press', equipment: 'Barbell',
  primary_muscle: 'Chest', instructions: ['Original'],
})
Object.assign(rows[1], {
  source: 'custom', is_custom: true, user_id: 'owner', external_id: 'seed-barbell-bench-press',
})
Object.assign(rows[1401], { external_id: '0025', image_url: path, thumbnail_url: path })
const offsets = []
const order = []
const query = {
  from(table) { assert.equal(table, 'exercises'); return this },
  select(_columns, options) { this.count = options.count; return this },
  eq(column, value) { assert.deepEqual([column, value], ['is_active', true]); return this },
  order(column) { order.push(column); return this },
  range(from, to) {
    assert.deepEqual(order.splice(0), ['name', 'id'])
    offsets.push(from)
    return {
      data: structuredClone(rows.slice(from, Math.min(from + 600, to + 1))),
      error: null, count: this.count === 'exact' ? rows.length : null,
    }
  },
}
const result = await loadExerciseCatalog(query)
assert.deepEqual(offsets, [0, 600, 1200])
assert.equal(result.data.length, 1402)
assert.equal(result.data[0].image_url, path)
assert.deepEqual(result.data[0].instructions, ['Original'])
assert.equal(result.data[1].image_url, null)
assert.equal(result.data[1401].equipment, 'Barbell')
assert.deepEqual(result.data[1401].instructions, ['First', 'Last'])
const failed = await loadExerciseCatalog({
  ...query, range(from, to) {
    return from > 0 ? { error: { message: 'Failed page' } } : query.range.call(this, from, to)
  },
})
assert.deepEqual(failed, { data: null, error: { message: 'Failed page' } })

const backend = 'https://api.example.invalid/'
const expected = 'https://api.example.invalid/exercise-images/0025?resolution=180'
assert.equal(proxyImageUrl(path, backend), expected)
assert.equal(proxyImageUrl(path), path)
assert.equal(proxyImageUrl(path, 'http://localhost:8000'), 'http://localhost:8000/exercise-images/0025?resolution=180')
for (const base of ['http://api.example.invalid', 'https://test:password@invalid.test', '//unknown', 'javascript:foo']) {
  assert.equal(proxyImageUrl(path, base), null)
}
assert.equal(directMediaUrl('javascript:foo'), null)
assert.equal(directMediaUrl('https://example.invalid/demo.mp4'), 'https://example.invalid/demo.mp4')
const signal = new AbortController().signal
let calls = 0
const original = globalThis.fetch
try {
  let response
  globalThis.fetch = async (url, options) => {
    calls++
    assert.equal(url, expected)
    assert.equal(options.headers.Authorization, 'Bearer session')
    assert.equal(options.referrerPolicy, 'no-referrer')
    assert.equal(options.redirect, 'error')
    assert.equal(options.credentials, 'omit')
    return response
  }
  for (const bad of [
    '/api/account', '//other.example/path', 'https://example.invalid' + path,
    '/api/exercise-images/../account', path + '&other=yes', '/api/exercise-images/%2e%2e',
  ]) {
    assert.equal(await loadProxyImage(bad, backend, () => assert.fail('must not read session'), signal), 'unavailable')
  }
  assert.equal(await loadProxyImage(path, backend, async () => undefined, signal), 'unavailable')
  assert.equal(calls, 0)
  for (const [status, type, expected] of [
    [429, 'text/plain', 'limited'], [404, 'text/plain', 'missing'],
    [503, 'application/json', 'unavailable'], [200, 'text/html', 'unavailable'],
    [200, 'image/svg+xml', 'unavailable'], [200, 'image/gif', 'image/gif'],
  ]) {
    response = new Response('sample', { status, headers: { 'content-type': type } })
    const media = await loadProxyImage(path, backend, async () => 'session', signal)
    assert.equal(typeof media === 'string' ? media : media.type, expected)
  }
} finally {
  globalThis.fetch = original
}
console.log('exercise catalog and media tests passed')
