// Use a star for the balance and compact right-aligned numbers for rewards.
import { Star } from 'lucide-react'
import { cn } from '../ui'

export function Points({ value, reward = false, className }: { value: number; reward?: boolean; className?: string }) {
  return (
    <span className={cn(
      'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-semibold tabular-nums',
      reward ? 'text-[13px] text-accent-warning' : 'text-base text-text-primary',
      className,
    )}>
      {!reward && <Star aria-hidden="true" size={19} className="fill-amber-400 text-amber-500" strokeWidth={1.75} />}
      {reward ? '+' : ''}{value.toLocaleString()} pts
    </span>
  )
}
