// Inline status banner with optional icon and dismiss action.
import { X, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { IconButton } from './IconButton'
import { cn } from './utils'

type Tone = 'default' | 'warning' | 'danger' | 'success'

type BannerProps = {
  icon?: LucideIcon
  tone?: Tone
  children: ReactNode
  onDismiss?: () => void
}

export function DismissibleBanner({ icon: Icon, tone = 'warning', children, onDismiss }: BannerProps) {
  const toneClass = {
    default: 'bg-surface-input text-text-primary',
    warning: 'bg-surface-warning text-text-primary',
    danger: 'bg-surface-danger text-text-primary',
    success: 'bg-surface-success text-text-primary',
  }[tone]

  return (
    <div className={cn('flex items-center gap-3 rounded-card px-4 py-2', toneClass)}>
      {Icon ? <Icon className="h-5 w-5 shrink-0" aria-hidden="true" /> : null}
      <div className="min-w-0 flex-1 text-sm">{children}</div>
      {onDismiss ? (
        <IconButton aria-label="Dismiss message" className="bg-surface-card/70" onClick={onDismiss}>
          <X className="h-4 w-4" aria-hidden="true" />
        </IconButton>
      ) : null}
    </div>
  )
}
