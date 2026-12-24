// Shared focus and keyboard behavior for modal overlays.
import { useEffectEvent, useLayoutEffect, useRef } from 'react'

// A confirmation or exercise dialog can open over an existing sheet.
const openOverlays: HTMLElement[] = []
const FOCUSABLE = 'a[href], button, textarea, input, select, video[controls], [tabindex]'

function tabStops(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0,
  )
}

export function useOverlayBehavior(open: boolean, onClose: () => void) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const close = useEffectEvent(onClose)

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!open || !container) return

    const opener = document.activeElement
    openOverlays.push(container)
    const initial = tabStops(container)[0] ?? container
    initial.focus({ preventScroll: true })

    function handleKeyDown(event: KeyboardEvent) {
      if (!container || event.defaultPrevented || openOverlays.at(-1) !== container) return
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
        return
      }
      if (event.key !== 'Tab') return

      const elements = tabStops(container)
      const active = document.activeElement
      const first = elements[0] ?? container
      const last = elements.at(-1) ?? container
      const boundary = event.shiftKey ? first : last

      if (active === boundary || active === container || !container.contains(active)) {
        event.preventDefault()
        const target = event.shiftKey ? last : first
        target.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      const wasTop = openOverlays.at(-1) === container
      openOverlays.splice(openOverlays.indexOf(container), 1)
      if (wasTop && opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [open])

  return containerRef
}
