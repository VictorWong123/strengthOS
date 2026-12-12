import { getSafeReturnTo } from './returnTo'

const OAUTH_RETURN_TO_KEY = 'strengthos:oauth-return-to'
const OAUTH_RETURN_TO_MAX_AGE_MS = 10 * 60 * 1000
const AUTH_ERROR_PARAMETERS = ['error', 'error_code', 'error_description'] as const
const AUTH_CREDENTIAL_PARAMETERS = [
  'access_token',
  'code',
  'expires_at',
  'expires_in',
  'provider_refresh_token',
  'provider_token',
  'refresh_token',
  'token_hash',
  'token_type',
  'type',
] as const

type StoredReturnTo = {
  path: string
  createdAt: number
}

export function recoveryRedirectUrl(currentOrigin = window.location.origin): string {
  return new URL('/auth/reset', currentOrigin).toString()
}

export function rememberOAuthReturnTo(path: string, storage: Storage = window.sessionStorage, now = Date.now()): void {
  const safePath = getSafeReturnTo(path)
  storage.setItem(OAUTH_RETURN_TO_KEY, JSON.stringify({ path: safePath, createdAt: now } satisfies StoredReturnTo))
}

export function consumeOAuthReturnTo(storage: Storage = window.sessionStorage, now = Date.now()): string | null {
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
  for (const parameter of [...AUTH_ERROR_PARAMETERS, ...AUTH_CREDENTIAL_PARAMETERS]) url.searchParams.delete(parameter)
  url.hash = ''
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`)
}

export function authCallbackHasError(url = new URL(window.location.href)): boolean {
  const hashParameters = hashSearchParameters(url)
  return AUTH_ERROR_PARAMETERS.some(
    (parameter) => url.searchParams.has(parameter) || hashParameters.has(parameter),
  )
}

export function loginCallbackNotice(url = new URL(window.location.href)): string | null {
  if (url.searchParams.get('passwordUpdated') === '1') return 'Password updated. Sign in with your new password.'

  const hashParameters = hashSearchParameters(url)
  if (hashParameters.get('type') === 'signup') return 'Email confirmed. Sign in with your password.'
  const hasError = AUTH_ERROR_PARAMETERS.some(
    (parameter) => url.searchParams.has(parameter) || hashParameters.has(parameter),
  )
  if (hasError) {
    const error = AUTH_ERROR_PARAMETERS.flatMap((parameter) => [
      url.searchParams.get(parameter) ?? '',
      hashParameters.get(parameter) ?? '',
    ]).join(' ').toLowerCase()
    if (error.includes('denied') || error.includes('cancel')) return 'Google sign-in was canceled.'
    return 'Google sign-in is unavailable. Use email and password or try again later.'
  }
  if (
    AUTH_CREDENTIAL_PARAMETERS.some(
      (parameter) => parameter !== 'code' && (url.searchParams.has(parameter) || hashParameters.has(parameter)),
    )
  ) {
    return 'This sign-in link is invalid or expired. Request a new link and try again.'
  }
  return null
}

export function clearLoginCallbackNotice(): void {
  const url = new URL(window.location.href)
  const hashParameters = hashSearchParameters(url)
  for (const parameter of [...AUTH_ERROR_PARAMETERS, ...AUTH_CREDENTIAL_PARAMETERS, 'passwordUpdated']) {
    url.searchParams.delete(parameter)
  }
  for (const parameter of [...AUTH_ERROR_PARAMETERS, ...AUTH_CREDENTIAL_PARAMETERS]) hashParameters.delete(parameter)
  url.hash = hashParameters.size ? `#${hashParameters.toString()}` : ''
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

export function loginHasAuthCallback(url = new URL(window.location.href)): boolean {
  const hashParameters = hashSearchParameters(url)
  return (
    AUTH_CREDENTIAL_PARAMETERS.some((parameter) => url.searchParams.has(parameter) || hashParameters.has(parameter)) ||
    authCallbackHasError(url)
  )
}

function hashSearchParameters(url: URL): URLSearchParams {
  return new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : url.hash)
}
