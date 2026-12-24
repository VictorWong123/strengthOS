// Sticky mobile page header with optional side actions and subtitle.
import type { ReactNode } from 'react'

type MobileHeaderProps = {
  title: ReactNode
  leftAction?: ReactNode
  rightAction?: ReactNode
  left?: ReactNode
  right?: ReactNode
  subtitle?: ReactNode
}

export function MobileHeader({ title, leftAction, rightAction, left, right, subtitle }: MobileHeaderProps) {
  const resolvedLeft = leftAction ?? left
  const resolvedRight = rightAction ?? right
  return (
    <header className="sticky top-0 z-30 -mx-4 bg-surface-page/95 px-4 pb-2 pt-[calc(12px+env(safe-area-inset-top))] backdrop-blur md:-mx-6 md:px-6">
      <div className="grid min-h-11 grid-cols-[1fr_auto_1fr] items-center gap-2">
        {resolvedLeft ? <div className="justify-self-start">{resolvedLeft}</div> : null}
        <div className="col-start-2 row-start-1 text-center">{title}</div>
        {resolvedRight ? <div className="col-start-3 row-start-1 justify-self-end">{resolvedRight}</div> : null}
      </div>
      {subtitle ? <div className="text-balance text-center text-sm text-text-secondary">{subtitle}</div> : null}
    </header>
  )
}
