// Centered empty state for screens or sections with no data.
import type { ReactNode } from 'react'
import { SurfaceCard } from './SurfaceCard'

type EmptyStateProps = {
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <SurfaceCard className="flex flex-col items-center gap-3 py-8 text-center">
      <div>
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-text-secondary">{description}</p>
      </div>
      {action}
    </SurfaceCard>
  )
}
