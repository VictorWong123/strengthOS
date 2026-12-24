// Bottom-docked modal sheet for mobile-first secondary flows.
import { useId, type ReactNode } from 'react'
import { TextButton } from './TextButton'
import { useOverlayBehavior } from './overlayBehavior'
import { cn } from './utils'

type BottomSheetProps = {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  className?: string
  contentClassName?: string
}

export function BottomSheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
  contentClassName,
}: BottomSheetProps) {
  const titleId = useId()
  const descriptionId = useId()
  const containerRef = useOverlayBehavior(open, onClose)

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="absolute inset-x-0 bottom-0 mx-auto max-w-app">
        <div
          ref={containerRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          tabIndex={-1}
          className={cn(
            'flex max-h-[92dvh] flex-col overflow-hidden rounded-t-modal bg-surface-card pb-safe-bottom shadow-panel outline-none',
            className,
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-4 pt-5">
            <div className="min-w-0 break-words">
              <h3 id={titleId} className="text-xl font-semibold tracking-tight">
                {title}
              </h3>
              {description ? (
                <p id={descriptionId} className="mt-1 text-sm text-text-secondary">
                  {description}
                </p>
              ) : null}
            </div>
            <TextButton className="-mr-2" aria-label="Close sheet" onClick={onClose}>Close</TextButton>
          </div>
          <div className={cn('scrollable-touch min-h-0 flex-1 overflow-y-auto px-5 pb-5', contentClassName)}>{children}</div>
          {footer ? <div className="shrink-0 border-t border-app-border px-4 py-4">{footer}</div> : null}
        </div>
      </div>
    </div>
  )
}
