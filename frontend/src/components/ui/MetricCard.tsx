// Keep related numbers aligned without a separate panel for each one.
import type { HTMLAttributes } from 'react'
import { cn } from './utils'

type MetricCardProps = HTMLAttributes<HTMLDivElement> & {
  label: string
  value: string
  detail?: string
  valueClassName?: string
}

export function MetricCard({ label, value, detail, className, valueClassName, ...props }: MetricCardProps) {
  return (
    <div className={cn('min-w-0', className)} {...props}>
      <div className="text-[13px] text-text-secondary">{label}</div>
      <div className={cn('mt-0.5 break-words text-xl font-semibold tabular-nums tracking-tight', valueClassName)}>{value}</div>
      {detail ? <div className="mt-1 text-sm text-text-secondary">{detail}</div> : null}
    </div>
  )
}
