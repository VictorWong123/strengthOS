// Placeholder block for loading card content.
import { cn } from './utils'

export function LoadingSkeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-input bg-surface-elevated motion-reduce:animate-none', className)} aria-hidden="true" />
}
