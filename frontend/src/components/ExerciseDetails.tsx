// Exercise details keep the title and workout action in reach while history scrolls.
import { useId, type ReactNode } from 'react'
import type { ExerciseHistorySession } from '../lib/exerciseHistory'
import type { Exercise } from '../lib/types'
import { ExerciseDetailsHeader } from './exercise-details/ExerciseDetailsHeader'
import { ExerciseDemonstration } from './exercise-details/ExerciseDemonstration'
import { ExerciseHistory } from './exercise-details/ExerciseHistory'
import { ExerciseInstructions } from './exercise-details/ExerciseInstructions'
import { SurfaceCard } from './ui'
import { useOverlayBehavior } from './ui/overlayBehavior'

type Props = {
  exercise: Exercise
  history: ExerciseHistorySession[]
  isLoading: boolean
  hasError: boolean
  onClose: () => void
  action?: ReactNode
}

export function ExerciseDetails({ exercise, history, isLoading, hasError, onClose, action }: Props) {
  const titleId = useId()
  const containerRef = useOverlayBehavior(true, onClose)

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col bg-overlay px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-safe"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <SurfaceCard className="mx-auto flex min-h-0 w-full max-w-app flex-col overflow-hidden p-0 shadow-panel">
        <ExerciseDetailsHeader exercise={exercise} titleId={titleId} onClose={onClose} />
        <div
          className="scrollable-touch min-h-0 space-y-5 overflow-y-auto p-4 focus-visible:-outline-offset-2 focus-visible:outline-accent-blue"
          tabIndex={0}
          role="region"
          aria-label="Exercise details and workout history"
        >
          <ExerciseDemonstration exercise={exercise} />
          <ExerciseInstructions steps={exercise.instructions} />
          <ExerciseHistory sessions={history} isLoading={isLoading} hasError={hasError} />
        </div>
        {action ? <div className="grid shrink-0 gap-3 border-t border-app-border p-4">{action}</div> : null}
      </SurfaceCard>
    </div>
  )
}
