// Open, start, or manage one saved routine.
import { Ellipsis } from 'lucide-react'
import type { Routine } from '../../lib/types'
import { LoadingSkeleton, SecondaryButton, TextButton, cn } from '../ui'

type RoutineCardProps = {
  routine: Routine
  summary: string
  isReordering: boolean
  onOpen: () => void
  onStart: () => void
  onOpenMenu: () => void
}

export function RoutineCard({ routine, summary, isReordering, onOpen, onStart, onOpenMenu }: RoutineCardProps) {
  return (
    <div className={cn(
      'flex items-center gap-2 bg-surface-card py-4',
      isReordering && 'rounded-card bg-surface-blue px-2 shadow-panel',
    )}>
      <button type="button" onClick={onOpen} className="touch-target min-w-0 flex-1 text-left">
        <span className="block truncate text-[17px] font-semibold">{routine.name}</span>
        <span className="mt-1 line-clamp-2 text-pretty text-sm text-text-secondary">{summary}</span>
      </button>
      <SecondaryButton
        data-routine-drag-ignore
        aria-label={`Start ${routine.name}`}
        className="min-h-11 bg-surface-blue px-4 py-2 text-sm text-accent-blue"
        onClick={onStart}
      >
        Start
      </SecondaryButton>
      <TextButton
        data-routine-drag-ignore
        className="-mr-2 text-text-secondary"
        aria-label={`Open ${routine.name} options`}
        onClick={onOpenMenu}
      >
        <Ellipsis size={21} aria-hidden="true" />
      </TextButton>
    </div>
  )
}

export function RoutineCardSkeleton() {
  return (
    <div className="flex items-center gap-4 py-4">
      <div className="min-w-0 flex-1 space-y-2">
        <LoadingSkeleton className="h-5 w-40" />
        <LoadingSkeleton className="h-4 w-2/3" />
      </div>
      <LoadingSkeleton className="h-11 w-16" />
    </div>
  )
}
