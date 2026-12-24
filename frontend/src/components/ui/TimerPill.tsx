// Clock pill for displaying elapsed or remaining time.
import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from './utils'

type TimerPillProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode
}

export function TimerPill({ children, className, ...props }: TimerPillProps) {
  return (
    <div className={cn('flex min-h-11 items-center rounded-full bg-surface-card px-2 py-2 text-sm font-semibold shadow-card min-[360px]:px-3', className)} {...props}>
      {children}
    </div>
  )
}
