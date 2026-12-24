// Keep page titles on the same left edge as the content below.
import type { ReactNode } from 'react'

type MobileHeaderProps = {
  title: ReactNode
  leftAction?: ReactNode
  rightAction?: ReactNode
}

export function MobileHeader({ title, leftAction, rightAction }: MobileHeaderProps) {
  return (
    <header className="sticky top-0 z-30 -mx-4 border-b border-app-border bg-surface-page px-4 pb-[7px] pt-[calc(12px+env(safe-area-inset-top))] md:-mx-6 md:px-6">
      <div className="flex min-h-11 items-center gap-3">
        {leftAction}
        <h1 className="min-w-0 flex-1 text-[26px] font-bold leading-tight tracking-tight">{title}</h1>
        {rightAction}
      </div>
    </header>
  )
}
