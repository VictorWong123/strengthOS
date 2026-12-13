import { consumeOAuthReturnTo } from './authFlow'
import { resolveReturnToFromSearch } from './returnTo'

const LOG_PREFIX = '[strengthOS oauth-login]'

type AuthRedirectSource = 'App.loginSessionGuard'

export function logAuthEvent(
  label: string,
  payload: Record<string, unknown> = {},
  resolution = resolveReturnToFromSearch(),
) {
  if (window.location.pathname === '/login' && resolution.hasReturnTo) console.info(LOG_PREFIX, label, payload)
}

export function assignReturnToAfterAuth(source: AuthRedirectSource) {
  const resolution = resolveReturnToFromSearch()
  const savedOAuthReturnTo = consumeOAuthReturnTo()
  const target = new URL(savedOAuthReturnTo ?? resolution.validatedReturnTo, window.location.href).toString()
  logAuthEvent('window.location.assign target', { source }, resolution)
  window.location.assign(target)
}
