// Error state surface with optional retry/action control.
import type { ReactNode } from 'react'
import { PrimaryButton } from './PrimaryButton'
import { SurfaceCard } from './SurfaceCard'

type ErrorStateProps = {
  title: string
  description: string
  action?: ReactNode
  message?: string
  onRetry?: () => void
}

export function ErrorState({ title, description, action, message, onRetry }: ErrorStateProps) {
  const resolvedTitle = title ?? 'Something went wrong'
  const resolvedDescription = description ?? message ?? 'Try again.'
  return (
    <SurfaceCard className="border border-accent-danger/20 bg-surface-danger">
      <h3 className="text-base font-semibold">{resolvedTitle}</h3>
      <p className="mt-1 text-sm text-text-secondary">{resolvedDescription}</p>
      {action ? <div className="mt-4">{action}</div> : null}
      {onRetry ? <PrimaryButton className="mt-4 w-full" onClick={onRetry}>Retry</PrimaryButton> : null}
    </SurfaceCard>
  )
}
