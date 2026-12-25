// Clock for displaying elapsed or remaining time.
import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from './utils'

type TimerPillProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode
}

export function TimerPill({ children, className, ...props }: TimerPillProps) {
  return (
    <div className={cn('flex min-h-11 items-center text-base font-semibold tabular-nums', className)} {...props}>
      {children}
    </div>
  )
}
