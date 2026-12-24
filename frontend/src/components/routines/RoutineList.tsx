// The saved routines section, its loading and error states, and drag feedback.
import { ChevronDown, ChevronUp } from 'lucide-react'
import type { Routine } from '../../lib/types'
import { ErrorState, SecondaryButton, SectionHeader, TextButton, cn } from '../ui'
import { RoutineCard, RoutineCardSkeleton } from './RoutineCard'
import { useRoutineReorder } from './useRoutineReorder'

export type RoutineListProps = {
  routines: Routine[]
  routineGroupExpanded: boolean
  showReorderHint: boolean
  isLoading: boolean
  loadError: string | null
  routineSummary: (routineId: string) => string
  onToggleRoutineGroup: () => void
  onDismissReorderHint: () => void
  onRetry: () => void
  onOpenRoutine: (routineId: string) => void
  onOpenRoutineMenu: (routineId: string) => void
  onStartRoutine: (routine: Routine) => void
  onReorderRoutines: (routineIds: string[]) => void
}

export function RoutineList({
  routines,
  routineGroupExpanded,
  showReorderHint,
  isLoading,
  loadError,
  routineSummary,
  onToggleRoutineGroup,
  onDismissReorderHint,
  onRetry,
  onOpenRoutine,
  onOpenRoutineMenu,
  onStartRoutine,
  onReorderRoutines,
}: RoutineListProps) {
  const { draggingRoutineId, dragOffsetY, getItemProps } = useRoutineReorder(routines, onReorderRoutines)
  const Chevron = routineGroupExpanded ? ChevronUp : ChevronDown

  function renderRows() {
    if (isLoading) {
      return (
        <div className="divide-y divide-app-border border-t border-app-border">
          <RoutineCardSkeleton />
          <RoutineCardSkeleton />
        </div>
      )
    }

    if (loadError) {
      return (
        <ErrorState
          title="Unable to load routines"
          description={loadError}
          action={<SecondaryButton onClick={onRetry}>Retry</SecondaryButton>}
        />
      )
    }

    if (!routines.length) {
      return <p className="pt-2 text-sm text-text-secondary">Create a routine to reuse your favorite exercises.</p>
    }

    return (
      <div className="divide-y divide-app-border border-t border-app-border">
        {routines.map((routine) => {
          const isReordering = draggingRoutineId === routine.id
          return (
            <div
              key={routine.id}
              {...getItemProps(routine.id)}
              className={cn(
                'relative touch-pan-y transition-transform duration-150',
                isReordering && 'z-20 cursor-grabbing select-none touch-none opacity-95 duration-0',
              )}
              style={isReordering ? { transform: `translate3d(0, ${dragOffsetY}px, 0) scale(1.03)` } : undefined}
            >
              <RoutineCard
                routine={routine}
                summary={routineSummary(routine.id)}
                isReordering={isReordering}
                onOpen={() => onOpenRoutine(routine.id)}
                onOpenMenu={() => onOpenRoutineMenu(routine.id)}
                onStart={() => onStartRoutine(routine)}
              />
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <section>
      <SectionHeader>
        <button
          type="button"
          onClick={onToggleRoutineGroup}
          aria-expanded={routineGroupExpanded}
          className="touch-target flex w-full items-center gap-2 text-left"
        >
          Routines
          <span className="text-sm font-normal text-text-secondary">{routines.length}</span>
          <Chevron size={18} className="ml-auto text-text-secondary" aria-hidden="true" />
        </button>
      </SectionHeader>
      {routineGroupExpanded ? (
        <>
          {showReorderHint && routines.length > 1 ? (
            <div className="flex items-center justify-between gap-2 text-sm text-text-secondary">
              Hold a routine to reorder it.
              <TextButton onClick={onDismissReorderHint}>Dismiss</TextButton>
            </div>
          ) : null}
          {renderRows()}
        </>
      ) : null}
    </section>
  )
}
