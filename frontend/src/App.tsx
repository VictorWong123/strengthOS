import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthView } from './components/AuthView'
import { OAuthConsentPage } from './components/OAuthConsentPage'
import { PasswordResetView } from './components/PasswordResetView'
import { SessionApp } from './components/session/SessionApp'
import { assignReturnToAfterAuth, logAuthEvent } from './lib/authRedirect'
import { authCallbackHasError, clearSensitiveAuthUrl, loginCallbackNotice, clearLoginCallbackNotice, loginHasAuthCallback } from './lib/authFlow'
import { cancelPendingGoogleSignIn } from './lib/googleAuth'
import { getRecoveryClient } from './lib/recoveryAuth'
import { supabase } from './lib/supabase'

export function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [isAuthLoading, setIsAuthLoading] = useState(true)
  const [recoverySession, setRecoverySession] = useState<Session | null>(null)
  const [isRecoveryLoading, setIsRecoveryLoading] = useState(() => window.location.pathname === '/auth/reset')
  const [recoveryError] = useState(() => authCallbackHasError())

  useEffect(() => {
    let mounted = true
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return
        setSession(data.session)
        setIsAuthLoading(false)
      })
      .catch(() => {
        if (!mounted) return
        setSession(null)
        setIsAuthLoading(false)
      })
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setIsAuthLoading(false)
    })
    return () => {
      mounted = false
      data.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (window.location.pathname !== '/auth/reset') return
    const client = getRecoveryClient()
    let mounted = true
    let acceptedRecovery = false
    const { data } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return
      if (event === 'PASSWORD_RECOVERY' && nextSession) {
        acceptedRecovery = true
        setRecoverySession(nextSession)
        clearSensitiveAuthUrl()
      } else if (event === 'SIGNED_OUT') {
        setRecoverySession(null)
      }
      setIsRecoveryLoading(false)
    })
    void client.auth.getSession().finally(() => {
      if (!mounted) return
      if (!acceptedRecovery) clearSensitiveAuthUrl()
      setIsRecoveryLoading(false)
    })
    return () => {
      mounted = false
      data.subscription.unsubscribe()
    }
  }, [])

  const pathname = window.location.pathname
  if (pathname === '/oauth/consent') {
    return <OAuthConsentPage session={session} isAuthLoading={isAuthLoading} onNavigate={(path) => window.location.assign(path)} />
  }
  if (pathname === '/auth/reset') {
    return <PasswordResetView recoverySession={recoverySession} isAuthLoading={isRecoveryLoading} recoveryError={recoveryError} />
  }
  if (pathname === '/login' && loginHasAuthCallback()) return <AuthView />
  if (!session && !isAuthLoading) return <AuthView />
  if (!session) return null
  if (pathname === '/login') return <LoginSessionRedirect />
  return <SessionApp key={session.user.id} session={session} />
}

function LoginSessionRedirect() {
  const hasRedirected = useRef(false)

  useEffect(() => {
    if (hasRedirected.current) return
    hasRedirected.current = true
    if (loginCallbackNotice()) {
      cancelPendingGoogleSignIn()
      clearLoginCallbackNotice()
    }
    logAuthEvent('App login session guard redirect')
    assignReturnToAfterAuth('App.loginSessionGuard')
  }, [])

  return null
}
