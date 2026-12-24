// Inline warning or error with an optional dismiss action.
import type { ReactNode } from 'react'
import { TextButton } from './TextButton'
import { cn } from './utils'

export type StatusMessage = {
  tone: 'warning' | 'danger'
  message: string
}

type BannerProps = {
  tone?: StatusMessage['tone']
  children: ReactNode
  onDismiss?: () => void
}

export function DismissibleBanner({ tone = 'warning', children, onDismiss }: BannerProps) {
  return (
    <div className={cn('flex items-center gap-3 rounded-card px-4 py-2 text-text-primary', tone === 'danger' ? 'bg-surface-danger' : 'bg-surface-warning')}>
      <div className="min-w-0 flex-1 text-sm">{children}</div>
      {onDismiss ? (
        <TextButton aria-label="Dismiss message" onClick={onDismiss}>Dismiss</TextButton>
      ) : null}
    </div>
  )
}
