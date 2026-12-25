// Fixed bottom action bar for mobile forms and workout flows.
import type { ReactNode } from 'react'
import { cn } from './utils'

type FixedBottomActionsProps = {
  children: ReactNode
  className?: string
}

export function FixedBottomActions({ children, className }: FixedBottomActionsProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-app border-t border-app-border bg-surface-page px-4 pb-nav pt-3 md:px-6">
      <div className={cn('flex gap-3 pb-3', className)}>{children}</div>
    </div>
  )
}
