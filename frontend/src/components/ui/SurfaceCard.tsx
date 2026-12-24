// Standard elevated card surface for grouped content.
import type { HTMLAttributes } from 'react'
import { cn } from './utils'

export function SurfaceCard({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={cn('rounded-card bg-surface-card shadow-card p-4', className)} {...props} />
}
