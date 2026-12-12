import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Dumbbell } from 'lucide-react'
import { clearLoginCallbackNotice, loginCallbackNotice, recoveryRedirectUrl } from '../lib/authFlow'
import { assignReturnToAfterAuth, logAuthEvent } from '../lib/authRedirect'
import { cancelAbandonedGoogleSignIn, cancelPendingGoogleSignIn, completeGoogleSignIn, signInWithGoogle } from '../lib/googleAuth'
import { isNativeApp } from '../lib/nativeDevice'
import { supabase } from '../lib/supabase'
import { Button, Card, Input, SecondaryButton } from './ui'

type AuthMode = 'sign-in' | 'sign-up' | 'forgot-password'

const RECOVERY_REQUEST_MESSAGE = 'If an account exists for that email, a password reset link is on its way.'

export function AuthView() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState(() => loginCallbackNotice() ?? '')
  const [mode, setMode] = useState<AuthMode>('sign-in')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const hasNavigatedAfterAuth = useRef(false)

  useEffect(() => {
    cancelAbandonedGoogleSignIn()
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    if (navigation?.type === 'back_forward') cancelPendingGoogleSignIn()
    if (loginCallbackNotice()) {
      cancelPendingGoogleSignIn()
      clearLoginCallbackNotice()
    }
    logAuthEvent('AuthView mounted')
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      logAuthEvent('onAuthStateChange event', { event, hasSession: Boolean(session) })
      if (session && event !== 'PASSWORD_RECOVERY') navigateToReturnTo('AuthView.onAuthStateChange')
    })
    void completeGoogleSignIn().catch((error: unknown) => {
      cancelPendingGoogleSignIn()
      const canceled = error instanceof Error && /cancel|denied/i.test(error.message)
      setMessage(canceled ? 'Google sign-in was canceled.' : 'Google sign-in is unavailable. Use email and password or try again later.')
      clearLoginCallbackNotice()
    })

    function handlePageShow(event: PageTransitionEvent) {
      if (!event.persisted) return
      cancelPendingGoogleSignIn()
      setIsSubmitting(false)
    }
    window.addEventListener('pageshow', handlePageShow)

    return () => {
      data.subscription.unsubscribe()
      window.removeEventListener('pageshow', handlePageShow)
    }
  }, [])

  function navigateToReturnTo(source: 'AuthView.signIn' | 'AuthView.onAuthStateChange') {
    if (hasNavigatedAfterAuth.current) return
    hasNavigatedAfterAuth.current = true
    assignReturnToAfterAuth(source)
  }

  async function signIn() {
    logAuthEvent('signInWithPassword start')
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) {
      logAuthEvent('signInWithPassword error', { status: error.status, code: error.code })
      setMessage(error.message)
      return
    }
    logAuthEvent('signInWithPassword success', { hasSession: Boolean(data.session), hasUser: Boolean(data.user) })
    setMessage('')
    navigateToReturnTo('AuthView.signIn')
  }

  async function signUp() {
    const { error } = await supabase.auth.signUp({ email: email.trim(), password })
    setMessage(error?.message ?? 'Check your email if confirmation is enabled.')
  }

  async function requestPasswordReset() {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: recoveryRedirectUrl(isNativeApp()),
      })
      setMessage(error ? 'We could not send a reset link right now. Try again later.' : RECOVERY_REQUEST_MESSAGE)
    } catch {
      setMessage('We could not send a reset link right now. Try again later.')
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSubmitting(true)
    setMessage('')
    try {
      if (mode === 'sign-in') await signIn()
      else if (mode === 'sign-up') await signUp()
      else await requestPasswordReset()
    } finally {
      setIsSubmitting(false)
    }
  }

  async function continueWithGoogle() {
    setIsSubmitting(true)
    setMessage('')
    try {
      await signInWithGoogle()
    } catch (error) {
      cancelPendingGoogleSignIn()
      const canceled = error instanceof Error && /cancel/i.test(error.message)
      setMessage(canceled ? 'Google sign-in was canceled.' : 'Google sign-in is unavailable. Use email and password or try again later.')
    } finally {
      setIsSubmitting(false)
    }
  }

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode)
    setMessage('')
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8">
      <form className="w-full max-w-md" onSubmit={submit}>
        <Card className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-accent-blue p-2">
              <Dumbbell className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-semibold">strengthOS</h1>
              <p className="text-sm text-gray-400">
                {mode === 'forgot-password' ? 'Reset your password.' : 'Track training without subscription bloat.'}
              </p>
            </div>
          </div>
          <Input aria-label="Email" autoComplete="email" type="email" placeholder="Email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          {mode !== 'forgot-password' ? (
            <Input aria-label="Password" autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'} type="password" placeholder="Password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          ) : null}
          <Button className="w-full" disabled={isSubmitting} type="submit">
            {mode === 'sign-in' ? 'Sign in' : mode === 'sign-up' ? 'Sign up' : 'Send reset link'}
          </Button>
          {mode !== 'forgot-password' ? (
            <>
              <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-text-muted"><span className="h-px flex-1 bg-white/10" />or<span className="h-px flex-1 bg-white/10" /></div>
              <SecondaryButton className="w-full" disabled={isSubmitting} onClick={() => void continueWithGoogle()}>Continue with Google</SecondaryButton>
            </>
          ) : null}
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-gray-400">
            {mode === 'sign-in' ? (
              <>
                <button className="font-medium text-accent-blue hover:underline" type="button" onClick={() => changeMode('forgot-password')}>Forgot password?</button>
                <button className="font-medium text-accent-blue hover:underline" type="button" onClick={() => changeMode('sign-up')}>Sign up</button>
              </>
            ) : (
              <button className="font-medium text-accent-blue hover:underline" type="button" onClick={() => changeMode('sign-in')}>Back to sign in</button>
            )}
          </div>
          {message ? <p role="status" className="text-sm text-gray-400">{message}</p> : null}
          <p className="text-center text-sm text-gray-400">
            <a className="hover:text-white hover:underline" href="/support">Support</a><span aria-hidden="true"> · </span><a className="hover:text-white hover:underline" href="/privacy">Privacy</a>
          </p>
        </Card>
      </form>
    </main>
  )
}
