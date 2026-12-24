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
  position?: 'bottom' | 'top'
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
  position = 'bottom',
}: BottomSheetProps) {
  const titleId = useId()
  const descriptionId = useId()
  const containerRef = useOverlayBehavior(open, onClose)

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        className={cn(
          'absolute inset-x-0 mx-auto max-w-[760px] px-3',
          position === 'top'
            ? 'top-[max(18px,env(safe-area-inset-top))]'
            : 'bottom-0 pb-[max(18px,env(safe-area-inset-bottom))]',
        )}
      >
        <div
          ref={containerRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          tabIndex={-1}
          className={cn(
            'flex max-h-[92dvh] flex-col overflow-hidden rounded-modal bg-surface-card shadow-panel outline-none',
            className,
          )}
        >
          <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-app-border" aria-hidden="true" />
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-4 pt-3">
            <div className="min-w-0 break-words">
              <h3 id={titleId} className="text-lg font-semibold">
                {title}
              </h3>
              {description ? (
                <p id={descriptionId} className="mt-1 text-sm text-text-secondary">
                  {description}
                </p>
              ) : null}
            </div>
            <TextButton aria-label="Close sheet" onClick={onClose}>Close</TextButton>
          </div>
          <div className={cn('scrollable-touch min-h-0 flex-1 overflow-y-auto px-4 pb-4', contentClassName)}>{children}</div>
          {footer ? <div className="shrink-0 border-t border-app-border px-4 py-4">{footer}</div> : null}
        </div>
      </div>
    </div>
  )
}
