// Compact, text-only action with a full-size touch target.
import type { ButtonHTMLAttributes } from 'react'
import { SecondaryButton } from './SecondaryButton'
import { cn } from './utils'

export function TextButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <SecondaryButton
      className={cn('min-h-11 shrink-0 bg-transparent px-2 py-2 text-sm font-medium text-accent-blue', className)}
      {...props}
    />
  )
}
