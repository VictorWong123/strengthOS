import { resolveReturnToFromSearch, type ReturnToResolution } from './returnTo'
import { consumeOAuthReturnTo } from './authFlow'

const LOG_PREFIX = '[strengthOS oauth-login]'

type AuthRedirectSource = 'AuthView.signIn' | 'AuthView.onAuthStateChange' | 'App.loginSessionGuard'

function shouldLogAuthRedirect(resolution: ReturnToResolution): boolean {
  return window.location.pathname === '/login' && resolution.hasReturnTo
}

function logAuthRedirect(label: string, payload: Record<string, unknown>) {
  console.info(LOG_PREFIX, label, payload)
}

export function logAuthEvent(label: string, payload: Record<string, unknown> = {}) {
  const resolution = resolveReturnToFromSearch()
  if (!shouldLogAuthRedirect(resolution)) return
  logAuthRedirect(label, payload)
}

export function assignReturnToAfterAuth(source: AuthRedirectSource) {
  const resolution = resolveReturnToFromSearch()
  const savedOAuthReturnTo = consumeOAuthReturnTo()
  const target = new URL(savedOAuthReturnTo ?? resolution.validatedReturnTo, window.location.href).toString()
  if (shouldLogAuthRedirect(resolution)) {
    logAuthRedirect('window.location.assign target', {
      source,
    })
  }

  window.location.assign(target)
}
