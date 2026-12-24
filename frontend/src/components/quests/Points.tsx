// The same gold star coin marks balances, rewards and prices.
import { Star } from 'lucide-react'
import { cn } from '../ui'

export function Points({ value, reward = false, className }: { value: number; reward?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-bold tabular-nums text-accent-warning', className)}>
      <span aria-hidden="true" className="grid h-[1.1rem] w-[1.1rem] place-items-center rounded-full border border-amber-500 bg-gradient-to-b from-yellow-200 to-amber-400 shadow-[0_1px_0_#c47b08]">
        <Star size={11} strokeWidth={2.5} fill="currentColor" className="text-amber-700" />
      </span>
      {reward ? '+' : ''}{value.toLocaleString()}<span className={reward ? 'sr-only' : undefined}> pts</span>
    </span>
  )
}
