import { Plus, Search } from 'lucide-react'
import { useRef, useState } from 'react'
import type { MouseEvent, PointerEvent, ReactNode } from 'react'
import type { Routine } from '../lib/types'
import { RoutineCard, RoutineCardSkeleton, RoutineEmptyState, RoutineGroup } from './RoutineUI'
import { ErrorState, MobileHeader, PrimaryButton, RoutineQuickAction, SecondaryButton, TextButton, cn } from './ui'

const ROUTINE_REORDER_HOLD_MS = 350
const ROUTINE_REORDER_MOVE_TOLERANCE_PX = 8

type WorkoutPageProps = {
  banners: ReactNode
  routines: Routine[]
  routineGroupExpanded: boolean
  showReorderHint: boolean
  isLoading: boolean
  loadError: string | null
  routineSummary: (routineId: string) => string
  onToggleRoutineGroup: () => void
  onDismissReorderHint: () => void
  onRetry: () => void
  onNavigate: (pathname: string) => void
  onStartEmptyWorkout: () => void
  onOpenRoutine: (routineId: string) => void
  onOpenRoutineMenu: (routineId: string) => void
  onStartRoutine: (routine: Routine) => void
  onReorderRoutines: (routineIds: string[]) => void
}

type RoutineDragRef = {
  id: string
  pointerId: number
  startY: number
  isDragging: boolean
}

export function WorkoutPage({
  banners,
  routines,
  routineGroupExpanded,
  showReorderHint,
  isLoading,
  loadError,
  routineSummary,
  onToggleRoutineGroup,
  onDismissReorderHint,
  onRetry,
  onNavigate,
  onStartEmptyWorkout,
  onOpenRoutine,
  onOpenRoutineMenu,
  onStartRoutine,
  onReorderRoutines,
}: WorkoutPageProps) {
  const [draggingRoutineId, setDraggingRoutineId] = useState<string | null>(null)
  const [dragOffsetY, setDragOffsetY] = useState(0)
  const itemRefs = useRef(new Map<string, HTMLDivElement>())
  const dragRef = useRef<RoutineDragRef | null>(null)
  const holdTimerRef = useRef<ReturnType<typeof window.setTimeout> | null>(null)
  const suppressClickRoutineRef = useRef<string | null>(null)

  function clearHoldTimer() {
    if (!holdTimerRef.current) return
    window.clearTimeout(holdTimerRef.current)
    holdTimerRef.current = null
  }

  function setRoutineItemRef(routineId: string, node: HTMLDivElement | null) {
    if (node) {
      itemRefs.current.set(routineId, node)
      return
    }
    itemRefs.current.delete(routineId)
  }

  function beginRoutineDrag(routineId: string) {
    const drag = dragRef.current
    if (!drag || drag.id !== routineId) return
    drag.isDragging = true
    setDragOffsetY(0)
    setDraggingRoutineId(routineId)
  }

  function handleRoutinePointerDown(event: PointerEvent<HTMLDivElement>, routineId: string) {
    if (event.button !== 0 || !event.isPrimary) return
    if ((event.target as HTMLElement).closest('[data-routine-drag-ignore]')) return

    clearHoldTimer()
    ;(event.target as Element).setPointerCapture(event.pointerId)
    dragRef.current = {
      id: routineId,
      pointerId: event.pointerId,
      startY: event.clientY,
      isDragging: false,
    }
    holdTimerRef.current = window.setTimeout(() => beginRoutineDrag(routineId), ROUTINE_REORDER_HOLD_MS)
  }

  function handleRoutinePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return

    const deltaY = Math.abs(event.clientY - drag.startY)
    if (!drag.isDragging) {
      if (deltaY > ROUTINE_REORDER_MOVE_TOLERANCE_PX) {
        clearHoldTimer()
        dragRef.current = null
      }
      return
    }

    event.preventDefault()
    setDragOffsetY(event.clientY - drag.startY)
    const currentIndex = routines.findIndex((routine) => routine.id === drag.id)
    if (currentIndex < 0) return

    const itemCenters = routines
      .filter((routine) => routine.id !== drag.id)
      .map((routine) => {
        const rect = itemRefs.current.get(routine.id)?.getBoundingClientRect()
        return rect ? { centerY: rect.top + rect.height / 2 } : null
      })
      .filter((item): item is { centerY: number } => Boolean(item))

    const firstAfterPointer = itemCenters.find((item) => event.clientY < item.centerY)
    const nextIndex = firstAfterPointer ? itemCenters.indexOf(firstAfterPointer) : itemCenters.length
    if (nextIndex === currentIndex) return

    const nextRoutineIds = routines.map((routine) => routine.id)
    const [target] = nextRoutineIds.splice(currentIndex, 1)
    nextRoutineIds.splice(nextIndex, 0, target)
    drag.startY = event.clientY
    setDragOffsetY(0)
    onReorderRoutines(nextRoutineIds)
  }

  function handleRoutinePointerEnd(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return

    clearHoldTimer()
    if (drag.isDragging) {
      event.preventDefault()
      event.stopPropagation()
      suppressClickRoutineRef.current = drag.id
      window.setTimeout(() => {
        if (suppressClickRoutineRef.current === drag.id) suppressClickRoutineRef.current = null
      }, 700)
    }
    dragRef.current = null
    setDraggingRoutineId(null)
    setDragOffsetY(0)
  }

  function handleRoutineClickCapture(event: MouseEvent<HTMLDivElement>, routineId: string) {
    if (suppressClickRoutineRef.current !== routineId) return
    event.preventDefault()
    event.stopPropagation()
    suppressClickRoutineRef.current = null
  }

  return (
    <div className="space-y-4">
      <MobileHeader title="Workout" />
      {banners}
      <div className="space-y-1">
        <PrimaryButton className="w-full" onClick={onStartEmptyWorkout}>
          Start empty workout
        </PrimaryButton>
        <div className="flex flex-wrap justify-between gap-x-2">
          <RoutineQuickAction title="New routine" icon={Plus} onClick={() => onNavigate('/routines/new')} />
          <RoutineQuickAction title="Exercises" icon={Search} onClick={() => onNavigate('/exercises')} />
        </div>
      </div>

      <RoutineGroup title="Routines" count={routines.length} expanded={routineGroupExpanded} onToggle={onToggleRoutineGroup}>
        {showReorderHint && routines.length > 1 ? (
          <div className="flex items-center justify-between gap-2 text-sm text-text-secondary">
            Hold a routine to reorder it.
            <TextButton onClick={onDismissReorderHint}>Dismiss</TextButton>
          </div>
        ) : null}
        {isLoading ? (
          <div className="divide-y divide-app-border border-t border-app-border">
            <RoutineCardSkeleton />
            <RoutineCardSkeleton />
          </div>
        ) : loadError ? (
          <ErrorState
            title="Unable to load routines"
            description={loadError}
            action={
              <SecondaryButton onClick={onRetry}>Retry</SecondaryButton>
            }
          />
        ) : routines.length ? (
          <div className="divide-y divide-app-border border-t border-app-border">
            {routines.map((routine) => (
              <div
                key={routine.id}
                ref={(node) => setRoutineItemRef(routine.id, node)}
                className={cn(
                  'relative touch-pan-y transition-transform duration-150',
                  draggingRoutineId === routine.id && 'z-20 cursor-grabbing select-none touch-none opacity-95 duration-0',
                )}
                style={
                  draggingRoutineId === routine.id
                    ? { transform: `translate3d(0, ${dragOffsetY}px, 0) scale(1.03)` }
                    : undefined
                }
                onPointerDown={(event) => handleRoutinePointerDown(event, routine.id)}
                onPointerMove={handleRoutinePointerMove}
                onPointerUp={handleRoutinePointerEnd}
                onPointerCancel={handleRoutinePointerEnd}
                onClickCapture={(event) => handleRoutineClickCapture(event, routine.id)}
              >
                <RoutineCard
                  routine={routine}
                  summary={routineSummary(routine.id)}
                  isReordering={draggingRoutineId === routine.id}
                  onOpen={() => onOpenRoutine(routine.id)}
                  onOpenMenu={() => onOpenRoutineMenu(routine.id)}
                  onStart={() => onStartRoutine(routine)}
                />
              </div>
            ))}
          </div>
        ) : (
          <RoutineEmptyState />
        )}
      </RoutineGroup>
    </div>
  )
}
