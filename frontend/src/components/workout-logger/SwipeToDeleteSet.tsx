// Keep the set editable until a deliberate left swipe is released.
import { ChevronsLeft } from 'lucide-react'
import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { cn } from '../ui'

const DRAG_SLOP = 8
// Leave enough room for a fingertip at either end of the row.
const FULL_SWIPE = 0.85

type Gesture = {
  pointerId: number
  x: number
  y: number
  width: number
  swiping: boolean
}

type Props = {
  children: ReactNode
  displayOrder: number
  onDelete: () => void
}

export function SwipeToDeleteSet({ children, displayOrder, onDelete }: Props) {
  const gesture = useRef<Gesture | null>(null)
  const suppressClick = useRef(false)
  const [progress, setProgress] = useState(0)
  const ready = progress >= FULL_SWIPE

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return
    suppressClick.current = false
    gesture.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      width: event.currentTarget.clientWidth,
      swiping: false,
    }
    // Capture on the original control so a regular tap still reaches it.
    event.target.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current
    if (!drag || event.pointerId !== drag.pointerId) return
    const left = drag.x - event.clientX
    const vertical = Math.abs(event.clientY - drag.y)
    if (!drag.swiping) {
      if (Math.max(Math.abs(left), vertical) < DRAG_SLOP) return
      suppressClick.current = true
      if (left <= vertical) {
        gesture.current = null
        return
      }
      drag.swiping = true
    }
    setProgress(Math.max(0, left / drag.width))
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current
    if (!drag || event.pointerId !== drag.pointerId) return
    gesture.current = null
    setProgress(0)
    // Recheck at release so reversing a full swipe always cancels deletion.
    if (event.type === 'pointerup' && drag.swiping && drag.x - event.clientX >= drag.width * FULL_SWIPE) {
      onDelete()
    }
  }

  return (
    <div
      className="relative isolate touch-pan-y touch-pinch-zoom select-none overflow-hidden rounded-lg"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
      onClickCapture={(event) => {
        if (suppressClick.current && event.detail > 0) {
          event.preventDefault()
          event.stopPropagation()
        }
      }}
    >
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 -z-10 flex items-center gap-2 px-3 text-sm font-medium',
          ready ? 'justify-center bg-accent-danger text-white' : 'justify-end bg-surface-danger text-accent-danger',
        )}
      >
        {ready ? 'Release to delete' : (
          <>
            {progress >= 0.5 ? 'Keep swiping' : null}
            <ChevronsLeft className="h-5 w-5" />
          </>
        )}
      </div>
      <div
        className={cn('workout-set-grid relative bg-surface-card', !progress && 'motion-safe:transition-transform')}
        style={{ transform: `translateX(-${ready ? 100 : progress * 100}%)` }}
      >
        {children}
      </div>
      <button
        type="button"
        className="sr-only rounded-lg bg-surface-danger text-accent-danger focus-visible:not-sr-only focus-visible:min-h-11 focus-visible:w-full focus-visible:-outline-offset-2"
        onClick={onDelete}
      >
        Delete set {displayOrder}
      </button>
    </div>
  )
}
