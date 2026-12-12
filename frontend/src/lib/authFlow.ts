import { getSafeReturnTo } from './returnTo'

const OAUTH_RETURN_TO_KEY = 'strengthos:oauth-return-to'
const OAUTH_RETURN_TO_MAX_AGE_MS = 10 * 60 * 1000
const WEB_APP_ORIGIN = 'https://strength-os-nu.vercel.app'
const AUTH_ERROR_PARAMETERS = ['error', 'error_code', 'error_description'] as const

type StoredReturnTo = {
  path: string
  createdAt: number
}

export function recoveryRedirectUrl(isNative: boolean, currentOrigin = window.location.origin): string {
  const origin = isNative ? WEB_APP_ORIGIN : currentOrigin
  return new URL('/auth/reset', origin).toString()
}

export function rememberOAuthReturnTo(
  path: string,
  storage: Storage = window.sessionStorage,
  now = Date.now(),
): void {
  const safePath = getSafeReturnTo(path)
  storage.setItem(OAUTH_RETURN_TO_KEY, JSON.stringify({ path: safePath, createdAt: now } satisfies StoredReturnTo))
}

export function consumeOAuthReturnTo(
  storage: Storage = window.sessionStorage,
  now = Date.now(),
): string | null {
  const stored = storage.getItem(OAUTH_RETURN_TO_KEY)
  storage.removeItem(OAUTH_RETURN_TO_KEY)
  if (!stored) return null

  try {
    const value = JSON.parse(stored) as Partial<StoredReturnTo>
    if (typeof value.path !== 'string' || typeof value.createdAt !== 'number') return null
    if (now - value.createdAt > OAUTH_RETURN_TO_MAX_AGE_MS || value.createdAt > now) return null
    return getSafeReturnTo(value.path)
  } catch {
    return null
  }
}

export function clearOAuthReturnTo(storage: Storage = window.sessionStorage): void {
  storage.removeItem(OAUTH_RETURN_TO_KEY)
}

export function clearSensitiveAuthUrl(): void {
  const url = new URL(window.location.href)
  const sensitiveParameters = [
    'access_token',
    'code',
    'error',
    'error_code',
    'error_description',
    'expires_at',
    'expires_in',
    'refresh_token',
    'token_type',
    'type',
  ]
  for (const parameter of sensitiveParameters) url.searchParams.delete(parameter)
  url.hash = ''
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`)
}

export function authCallbackHasError(url = new URL(window.location.href)): boolean {
  const hashParameters = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : url.hash)
  return (
    url.searchParams.has('error') ||
    url.searchParams.has('error_description') ||
    hashParameters.has('error') ||
    hashParameters.has('error_description')
  )
}

export function loginCallbackNotice(url = new URL(window.location.href)): string | null {
  if (url.searchParams.get('passwordUpdated') === '1') {
    return 'Password updated. Sign in with your new password.'
  }

  const hashParameters = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : url.hash)
  const hasError = AUTH_ERROR_PARAMETERS.some(
    (parameter) => url.searchParams.has(parameter) || hashParameters.has(parameter),
  )
  if (!hasError) return null
  const error = AUTH_ERROR_PARAMETERS.flatMap((parameter) => [
    url.searchParams.get(parameter) ?? '',
    hashParameters.get(parameter) ?? '',
  ]).join(' ').toLowerCase()
  if (error.includes('denied') || error.includes('cancel')) return 'Google sign-in was canceled.'
  return 'Google sign-in is unavailable. Use email and password or try again later.'
}

export function clearLoginCallbackNotice(): void {
  const url = new URL(window.location.href)
  const hashParameters = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : url.hash)
  for (const parameter of [...AUTH_ERROR_PARAMETERS, 'passwordUpdated']) {
    url.searchParams.delete(parameter)
  }
  for (const parameter of AUTH_ERROR_PARAMETERS) hashParameters.delete(parameter)
  url.hash = hashParameters.size ? `#${hashParameters.toString()}` : ''
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}
