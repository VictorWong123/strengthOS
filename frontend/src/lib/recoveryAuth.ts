import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { supabasePublishableKey, supabaseUrl } from './supabase'

const RECOVERY_STORAGE_KEY = 'strengthos-password-recovery'

let recoveryClient: SupabaseClient | null = null

export function getRecoveryClient(): SupabaseClient {
  recoveryClient ??= createClient(supabaseUrl ?? '', supabasePublishableKey ?? '', {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: true,
      flowType: 'implicit',
      persistSession: false,
      storageKey: RECOVERY_STORAGE_KEY,
    },
  })
  return recoveryClient
}
