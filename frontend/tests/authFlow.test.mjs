import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

globalThis.window = {
  location: new URL('https://strength-os-nu.vercel.app/login'),
  sessionStorage: null,
}

async function transpileModule(path, replacements = []) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  let transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText
  for (const [from, to] of replacements) transpiled = transpiled.replace(from, to)
  return `data:text/javascript;base64,${Buffer.from(transpiled).toString('base64')}`
}

const returnToUrl = await transpileModule('../src/lib/returnTo.ts')
const authFlowUrl = await transpileModule('../src/lib/authFlow.ts', [["'./returnTo'", `'${returnToUrl}'`]])
const {
  clearLoginCallbackNotice,
  consumeOAuthReturnTo,
  loginCallbackNotice,
  loginHasAuthCallback,
  rememberOAuthReturnTo,
  scrubAuthParameters,
} = await import(authFlowUrl)

class MemoryStorage {
  values = new Map()

  getItem(key) { return this.values.get(key) ?? null }
  removeItem(key) { this.values.delete(key) }
  setItem(key, value) { this.values.set(key, value) }
}

const storage = new MemoryStorage()
rememberOAuthReturnTo('/profile', storage, 1_000)
assert.equal(consumeOAuthReturnTo(storage, 1_500), '/profile')
assert.equal(consumeOAuthReturnTo(storage, 1_500), null)
rememberOAuthReturnTo('//evil.example', storage, 1_000)
assert.equal(consumeOAuthReturnTo(storage, 1_500), '/')
rememberOAuthReturnTo('/profile', storage, 1_000)
assert.equal(consumeOAuthReturnTo(storage, 1_000 + 10 * 60 * 1_000 + 1), null)

const combinedError = new URL(
  'https://strength-os-nu.vercel.app/login?code=ignored&error=access_denied&returnTo=%2Fprofile#error_description=cancelled',
)
assert.equal(loginCallbackNotice(combinedError), 'Google sign-in was canceled.')
assert.equal(loginHasAuthCallback(combinedError), true)

const validGoogleCode = new URL('https://strength-os-nu.vercel.app/login?code=pkce-code&returnTo=%2Fprofile')
assert.equal(loginCallbackNotice(validGoogleCode), null)
assert.equal(loginHasAuthCallback(validGoogleCode), true)

const hashOnlyError = new URL(
  'https://strength-os-nu.vercel.app/login?returnTo=%2Fprofile#error=access_denied&error_description=cancelled',
)
assert.equal(loginCallbackNotice(hashOnlyError), 'Google sign-in was canceled.')

const recoveryOnLogin = new URL(
  'https://strength-os-nu.vercel.app/login#access_token=secret&refresh_token=secret&type=recovery',
)
assert.equal(loginHasAuthCallback(recoveryOnLogin), true)
assert.match(loginCallbackNotice(recoveryOnLogin), /invalid or expired/)

const queryCredentials = new URL(
  'https://strength-os-nu.vercel.app/login?access_token=secret&refresh_token=secret&token_hash=secret',
)
assert.equal(loginHasAuthCallback(queryCredentials), true)
assert.match(loginCallbackNotice(queryCredentials), /invalid or expired/)

let replacedPath = ''
globalThis.window = {
  history: {
    state: null,
    replaceState(_state, _title, path) { replacedPath = path },
  },
  location: combinedError,
}
clearLoginCallbackNotice()
assert.equal(replacedPath, '/login?returnTo=%2Fprofile')

assert.equal(
  scrubAuthParameters(new URL('https://example.com/profile?code=secret&tab=history#access_token=secret&section=sets')),
  '/profile?tab=history#section=sets',
)
assert.equal(
  scrubAuthParameters(
    new URL('https://example.com/auth/reset?code=secret#access_token=secret&section=sets'),
    { clearHash: true },
  ),
  '/auth/reset',
)

console.log('auth flow tests passed')
