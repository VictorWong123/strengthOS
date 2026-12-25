// A bounded group for related interactive controls.
import type { HTMLAttributes } from 'react'
import { cn } from './utils'

export function SurfaceCard({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <section className={cn('rounded-card border border-app-border bg-surface-card p-4', className)} {...props} />
}
