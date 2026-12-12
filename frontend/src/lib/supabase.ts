import { createClient } from '@supabase/supabase-js'

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
export const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

function shouldDetectPrimarySessionInUrl(): boolean {
  if (typeof window === 'undefined') return true
  if (window.location.pathname === '/auth/reset') return false
  if (window.location.pathname !== '/login') return true
  const searchParameters = new URLSearchParams(window.location.search)
  return !searchParameters.has('code') && !searchParameters.has('error') && !searchParameters.has('error_description')
}

if (!supabaseUrl || !supabasePublishableKey) {
  console.warn('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY')
}

export const supabase = createClient(supabaseUrl ?? '', supabasePublishableKey ?? '', {
  auth: {
    detectSessionInUrl: shouldDetectPrimarySessionInUrl(),
  },
})
