// Hold to drag a routine. A scroll before the hold cancels it, and a drop consumes the following click.
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import type { Routine } from '../../lib/types'

const HOLD_MS = 350
const MOVE_TOLERANCE_PX = 8
const SUPPRESS_CLICK_MS = 700

type RoutineDrag = {
  id: string
  pointerId: number
  startY: number
  isDragging: boolean
}

export function useRoutineReorder(routines: Routine[], onReorder: (routineIds: string[]) => void) {
  const [draggingRoutineId, setDraggingRoutineId] = useState<string | null>(null)
  const [dragOffsetY, setDragOffsetY] = useState(0)
  const items = useRef(new Map<string, HTMLDivElement>())
  const dragRef = useRef<RoutineDrag | null>(null)
  const holdTimer = useRef<number | undefined>(undefined)
  const suppressedClick = useRef<string | null>(null)
  const clickTimers = useRef(new Set<number>())

  useEffect(() => {
    const timers = clickTimers.current
    return () => {
      window.clearTimeout(holdTimer.current)
      for (const timer of timers) window.clearTimeout(timer)
    }
  }, [])

  function onPointerDown(event: PointerEvent<HTMLDivElement>, id: string) {
    if (event.button !== 0 || !event.isPrimary) return
    const target = event.target as Element
    if (target.closest('[data-routine-drag-ignore]')) return

    window.clearTimeout(holdTimer.current)
    target.setPointerCapture(event.pointerId)
    const drag = { id, pointerId: event.pointerId, startY: event.clientY, isDragging: false }
    dragRef.current = drag
    holdTimer.current = window.setTimeout(() => {
      if (dragRef.current !== drag) return
      drag.isDragging = true
      setDragOffsetY(0)
      setDraggingRoutineId(id)
    }, HOLD_MS)
  }

  function insertionIndex(draggedId: string, pointerY: number) {
    // Count the rows above the pointer, excluding the moving row itself.
    let index = 0
    for (const routine of routines) {
      if (routine.id === draggedId) continue
      const rect = items.current.get(routine.id)?.getBoundingClientRect()
      if (!rect) continue
      if (pointerY < rect.top + rect.height / 2) break
      index++
    }
    return index
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return

    const deltaY = event.clientY - drag.startY
    if (!drag.isDragging) {
      if (Math.abs(deltaY) > MOVE_TOLERANCE_PX) {
        window.clearTimeout(holdTimer.current)
        dragRef.current = null
      }
      return
    }

    event.preventDefault()
    setDragOffsetY(deltaY)
    const currentIndex = routines.findIndex((routine) => routine.id === drag.id)
    if (currentIndex < 0) return
    const nextIndex = insertionIndex(drag.id, event.clientY)
    if (nextIndex === currentIndex) return

    const nextIds = routines.map((routine) => routine.id)
    nextIds.splice(currentIndex, 1)
    nextIds.splice(nextIndex, 0, drag.id)
    drag.startY = event.clientY
    setDragOffsetY(0)
    onReorder(nextIds)
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return

    window.clearTimeout(holdTimer.current)
    if (drag.isDragging) {
      event.preventDefault()
      event.stopPropagation()
      suppressedClick.current = drag.id
      // Keep each drop's expiry independent when a user drags two rows in quick succession.
      const timer = window.setTimeout(() => {
        clickTimers.current.delete(timer)
        if (suppressedClick.current === drag.id) suppressedClick.current = null
      }, SUPPRESS_CLICK_MS)
      clickTimers.current.add(timer)
    }
    dragRef.current = null
    setDraggingRoutineId(null)
    setDragOffsetY(0)
  }

  function getItemProps(id: string) {
    return {
      ref(node: HTMLDivElement | null) {
        if (node) items.current.set(id, node)
        else items.current.delete(id)
      },
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => onPointerDown(event, id),
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onClickCapture(event: MouseEvent<HTMLDivElement>) {
        if (suppressedClick.current !== id) return
        event.preventDefault()
        event.stopPropagation()
        suppressedClick.current = null
      },
    }
  }

  return { draggingRoutineId, dragOffsetY, getItemProps }
}
