// Clock setting with a label and current duration.
import { Clock3 } from 'lucide-react'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from './utils'

type TimerSettingButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
  value: string
}

export function TimerSettingButton({ label, value, className, type = 'button', ...props }: TimerSettingButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'touch-target flex items-center justify-center gap-2 rounded-full bg-surface-card px-2 text-accent-blue shadow-card transition active:bg-surface-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue min-[360px]:px-3',
        className,
      )}
      {...props}
    >
      <span className="flex items-center gap-2 text-sm font-medium text-text-secondary">
        <Clock3 className="hidden h-4 w-4 text-accent-blue min-[400px]:block" aria-hidden="true" />
        {label}
      </span>
      <span className="font-semibold">{value}</span>
    </button>
  )
}
