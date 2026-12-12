import { createClient } from '@supabase/supabase-js'

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
export const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

function scrubUnexpectedSessionParameters(): void {
  if (typeof window === 'undefined' || ['/login', '/auth/reset'].includes(window.location.pathname)) return
  const url = new URL(window.location.href)
  const hashParameters = new URLSearchParams(url.hash.replace(/^#/, ''))
  const authParameters = [
    'access_token',
    'code',
    'error',
    'error_code',
    'error_description',
    'expires_at',
    'expires_in',
    'provider_refresh_token',
    'provider_token',
    'refresh_token',
    'token_hash',
    'token_type',
    'type',
  ]
  const hasAuthParameters = authParameters.some(
    (parameter) => url.searchParams.has(parameter) || hashParameters.has(parameter),
  )
  if (!hasAuthParameters) return
  for (const parameter of authParameters) {
    url.searchParams.delete(parameter)
    hashParameters.delete(parameter)
  }
  url.hash = hashParameters.size ? `#${hashParameters.toString()}` : ''
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

scrubUnexpectedSessionParameters()

if (!supabaseUrl || !supabasePublishableKey) {
  console.warn('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY')
}

export const supabase = createClient(supabaseUrl ?? '', supabasePublishableKey ?? '', {
  auth: { detectSessionInUrl: false },
})
