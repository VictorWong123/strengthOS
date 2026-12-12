import { createClient } from '@supabase/supabase-js'
import { authCallbackHasError, clearOAuthReturnTo, clearSensitiveAuthUrl, rememberOAuthReturnTo } from './authFlow'
import { getSafeReturnToFromSearch } from './returnTo'
import { supabase, supabasePublishableKey, supabaseUrl } from './supabase'

const GOOGLE_AUTH_STORAGE_KEY = 'strengthos-google-pkce'
const GOOGLE_AUTH_OUTBOUND_KEY = 'strengthos-google-outbound'

const googleOAuthClient = createClient(supabaseUrl ?? '', supabasePublishableKey ?? '', {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    flowType: 'pkce',
    persistSession: true,
    storage: window.sessionStorage,
    storageKey: GOOGLE_AUTH_STORAGE_KEY,
  },
})

let googleCompletion: Promise<void> | null = null

export async function signInWithGoogle(): Promise<void> {
  await requireGoogleProvider()
  rememberOAuthReturnTo(getSafeReturnToFromSearch())
  const redirectTo = new URL('/login', window.location.origin).toString()
  const { data, error } = await googleOAuthClient.auth.signInWithOAuth({
    provider: 'google',
    options: {
      queryParams: { prompt: 'select_account' },
      redirectTo,
      skipBrowserRedirect: true,
    },
  })
  if (error || !data.url) throw error ?? new Error('Google sign-in could not start.')
  window.sessionStorage.setItem(GOOGLE_AUTH_OUTBOUND_KEY, '1')
  window.location.assign(data.url)
}

export async function completeGoogleSignIn(): Promise<void> {
  if (window.location.pathname !== '/login') return
  const code = new URL(window.location.href).searchParams.get('code')
  if (!code) return
  if (window.sessionStorage.getItem(GOOGLE_AUTH_OUTBOUND_KEY) !== '1') {
    clearSensitiveAuthUrl()
    cancelPendingGoogleSignIn()
    throw new Error('Google sign-in could not be verified.')
  }

  const { data } = await supabase.auth.getSession()
  if (data.session) {
    clearSensitiveAuthUrl()
    cancelPendingGoogleSignIn()
    window.location.replace(window.location.href)
    return
  }

  googleCompletion ??= exchangeGoogleCode(code).finally(() => {
    googleCompletion = null
  })
  return googleCompletion
}

async function exchangeGoogleCode(code: string): Promise<void> {
  const { data, error } = await googleOAuthClient.auth.exchangeCodeForSession(code)
  clearSensitiveAuthUrl()
  try {
    if (error) throw error
    if (!data.session) throw new Error('Google sign-in did not return a session.')
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    })
    if (sessionError) throw sessionError
  } finally {
    clearGooglePkceStorage()
  }
}

async function requireGoogleProvider(): Promise<void> {
  if (!supabaseUrl || !supabasePublishableKey) throw new Error('Google sign-in is unavailable.')
  const response = await fetch(new URL('/auth/v1/settings', supabaseUrl), {
    headers: { apikey: supabasePublishableKey },
  })
  if (!response.ok) throw new Error('Google sign-in is unavailable.')
  const settings = (await response.json()) as { external?: { google?: boolean } }
  if (settings.external?.google !== true) throw new Error('Google sign-in is unavailable.')
}

export function cancelPendingGoogleSignIn(): void {
  googleCompletion = null
  clearGooglePkceStorage()
  clearOAuthReturnTo()
}

export function cancelAbandonedGoogleSignIn(): void {
  if (window.location.pathname !== '/login') return
  const url = new URL(window.location.href)
  if (url.searchParams.has('code') || authCallbackHasError(url)) return
  if (window.sessionStorage.getItem(GOOGLE_AUTH_OUTBOUND_KEY) === '1') cancelPendingGoogleSignIn()
}

function clearGooglePkceStorage(): void {
  window.sessionStorage.removeItem(GOOGLE_AUTH_STORAGE_KEY)
  window.sessionStorage.removeItem(`${GOOGLE_AUTH_STORAGE_KEY}-code-verifier`)
  window.sessionStorage.removeItem(GOOGLE_AUTH_OUTBOUND_KEY)
}
