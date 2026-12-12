import { registerPlugin } from '@capacitor/core'
import { createClient, type SupportedStorage } from '@supabase/supabase-js'
import { clearOAuthReturnTo, clearSensitiveAuthUrl, rememberOAuthReturnTo } from './authFlow'
import { isNativeApp } from './nativeDevice'
import { NATIVE_AUTH_REDIRECT_URL, nativeAuthorizationCode } from './nativeOAuthCallback'
import { getSafeReturnToFromSearch } from './returnTo'
import { supabase, supabasePublishableKey, supabaseUrl } from './supabase'

const GOOGLE_AUTH_STORAGE_KEY = 'strengthos-google-pkce'
const GOOGLE_AUTH_OUTBOUND_KEY = 'strengthos-google-outbound'

type AuthSessionPlugin = {
  start(options: { url: string }): Promise<{ callbackUrl: string }>
}

const NativeAuthSession = registerPlugin<AuthSessionPlugin>('AuthSession')

class MemoryStorage implements SupportedStorage {
  private values = new Map<string, string>()

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }

  removeItem(key: string): void {
    this.values.delete(key)
  }
}

const nativeOAuthClient = createClient(supabaseUrl ?? '', supabasePublishableKey ?? '', {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    flowType: 'pkce',
    persistSession: true,
    storage: typeof window === 'undefined' ? new MemoryStorage() : window.sessionStorage,
    storageKey: GOOGLE_AUTH_STORAGE_KEY,
  },
})

let googleCompletion: Promise<void> | null = null

export async function signInWithGoogle(): Promise<void> {
  await requireGoogleProvider()
  rememberOAuthReturnTo(getSafeReturnToFromSearch())
  if (isNativeApp()) {
    await signInWithNativeGoogle()
    return
  }

  const redirectTo = new URL('/login', window.location.origin).toString()
  const { data, error } = await nativeOAuthClient.auth.signInWithOAuth({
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

  googleCompletion ??= exchangeGoogleCode(code).finally(() => {
    googleCompletion = null
  })
  return googleCompletion
}

async function exchangeGoogleCode(code: string): Promise<void> {
  const { data, error } = await nativeOAuthClient.auth.exchangeCodeForSession(code)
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

async function signInWithNativeGoogle(): Promise<void> {
  const { data, error } = await nativeOAuthClient.auth.signInWithOAuth({
    provider: 'google',
    options: {
      queryParams: { prompt: 'select_account' },
      redirectTo: NATIVE_AUTH_REDIRECT_URL,
      skipBrowserRedirect: true,
    },
  })
  if (error || !data.url) throw error ?? new Error('Google sign-in could not start.')

  try {
    const { callbackUrl } = await NativeAuthSession.start({ url: data.url })
    const code = nativeAuthorizationCode(callbackUrl)
    const { data: sessionData, error: exchangeError } = await nativeOAuthClient.auth.exchangeCodeForSession(code)
    if (exchangeError) throw exchangeError
    if (!sessionData.session) throw new Error('Google sign-in did not return a session.')

    const { error: sessionError } = await supabase.auth.setSession({
      access_token: sessionData.session.access_token,
      refresh_token: sessionData.session.refresh_token,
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
  if (url.searchParams.has('code') || url.searchParams.has('error')) return
  if (window.sessionStorage.getItem(GOOGLE_AUTH_OUTBOUND_KEY) === '1') cancelPendingGoogleSignIn()
}

function clearGooglePkceStorage(): void {
  if (typeof window === 'undefined') return
  window.sessionStorage.removeItem(GOOGLE_AUTH_STORAGE_KEY)
  window.sessionStorage.removeItem(`${GOOGLE_AUTH_STORAGE_KEY}-code-verifier`)
  window.sessionStorage.removeItem(GOOGLE_AUTH_OUTBOUND_KEY)
}
