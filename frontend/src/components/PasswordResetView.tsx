import { useState, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { KeyRound } from 'lucide-react'
import { getRecoveryClient } from '../lib/recoveryAuth'
import { Button, Card, Input, SecondaryButton } from './ui'

const MINIMUM_PASSWORD_LENGTH = 8

type PasswordResetViewProps = {
  recoverySession: Session | null
  isAuthLoading: boolean
  recoveryError: boolean
}

export function PasswordResetView({ recoverySession, isAuthLoading, recoveryError }: PasswordResetViewProps) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isComplete, setIsComplete] = useState(false)

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password !== confirmation) {
      setMessage('Passwords do not match.')
      return
    }

    setIsSubmitting(true)
    setMessage('')
    const recoveryClient = getRecoveryClient()
    const { error } = await recoveryClient.auth.updateUser({ password })
    if (error) {
      setMessage('Password could not be updated. Try again.')
      setIsSubmitting(false)
      return
    }

    setIsComplete(true)
    setIsSubmitting(false)
    const { error: signOutError } = await recoveryClient.auth.signOut({ scope: 'local' })
    if (!signOutError) window.location.replace('/login?passwordUpdated=1')
  }

  async function returnToSignIn() {
    await getRecoveryClient().auth.signOut({ scope: 'local' }).catch(() => undefined)
    window.location.replace('/login?passwordUpdated=1')
  }

  if (isAuthLoading) return null
  if (!recoverySession || recoveryError) {
    return (
      <ResetShell>
        <h1 className="text-xl font-semibold">Reset link unavailable</h1>
        <p className="mt-2 text-sm text-text-secondary">This password reset link is invalid or expired. Request a new one from the sign-in screen.</p>
        <SecondaryButton className="mt-5 w-full" onClick={() => window.location.replace('/login')}>Return to sign in</SecondaryButton>
      </ResetShell>
    )
  }
  if (isComplete) {
    return (
      <ResetShell>
        <h1 className="text-xl font-semibold">Password updated</h1>
        <p className="mt-2 text-sm text-text-secondary">Your password was changed. Sign in again with your new password.</p>
        <Button className="mt-5 w-full" onClick={() => void returnToSignIn()}>Continue to sign in</Button>
      </ResetShell>
    )
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8">
      <form className="w-full max-w-md" onSubmit={updatePassword}>
        <Card className="space-y-5">
          <input autoComplete="username" hidden readOnly type="email" value={recoverySession.user.email ?? ''} />
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-accent-blue p-2 text-white"><KeyRound className="h-5 w-5" aria-hidden="true" /></div>
            <div>
              <h1 className="text-xl font-semibold">Choose a new password</h1>
              <p className="text-sm text-text-secondary">Use at least {MINIMUM_PASSWORD_LENGTH} characters.</p>
            </div>
          </div>
          <Input aria-label="New password" autoComplete="new-password" minLength={MINIMUM_PASSWORD_LENGTH} placeholder="New password" required type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          <Input aria-label="Confirm new password" autoComplete="new-password" minLength={MINIMUM_PASSWORD_LENGTH} placeholder="Confirm new password" required type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
          <Button className="w-full" disabled={isSubmitting} type="submit">Update password</Button>
          {message ? <p role="alert" className="text-sm text-text-secondary">{message}</p> : null}
        </Card>
      </form>
    </main>
  )
}

function ResetShell({ children }: { children: ReactNode }) {
  return <main className="flex min-h-screen items-center justify-center px-4 py-8"><Card className="w-full max-w-md">{children}</Card></main>
}
