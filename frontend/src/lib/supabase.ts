import { createClient } from '@supabase/supabase-js'
import { loginHasAuthCallback, scrubAuthParameters } from './authFlow'

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
export const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

function scrubUnexpectedSessionParameters(): void {
  if (typeof window === 'undefined' || ['/login', '/auth/reset'].includes(window.location.pathname)) return
  const url = new URL(window.location.href)
  if (!loginHasAuthCallback(url)) return
  window.history.replaceState(window.history.state, '', scrubAuthParameters(url))
}

scrubUnexpectedSessionParameters()

if (!supabaseUrl || !supabasePublishableKey) {
  console.warn('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY')
}

export const supabase = createClient(supabaseUrl ?? '', supabasePublishableKey ?? '', {
  auth: { detectSessionInUrl: false },
})
