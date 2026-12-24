import type { ReactNode } from 'react'
import type { Exercise } from '../lib/types'
import { ExercisePicker } from './ExercisePicker'
import { ErrorState, BackButton, MobileHeader, SecondaryButton } from './ui'

type ExercisesPageProps = {
  banners: ReactNode
  exercises: Exercise[]
  isLoading: boolean
  loadError: string | null
  onBack: () => void
  onRetry: () => void
  onSelect: (exercise: Exercise) => void
  onOpenDetails: (exercise: Exercise) => void
}

export function ExercisesPage({
  banners,
  exercises,
  isLoading,
  loadError,
  onBack,
  onRetry,
  onSelect,
  onOpenDetails,
}: ExercisesPageProps) {
  return (
    <div className="space-y-4">
      <MobileHeader title="Exercises" leftAction={<BackButton onClick={onBack} />} />
      {banners}
      {loadError && !isLoading ? (
        <ErrorState
          title="Unable to load exercises"
          description={loadError}
          action={<SecondaryButton onClick={onRetry}>Retry</SecondaryButton>}
        />
      ) : (
        <ExercisePicker
          exercises={exercises}
          isLoading={isLoading}
          actionLabel="Add"
          stickyTopClassName="top-[calc(64px+env(safe-area-inset-top))]"
          onSelect={onSelect}
          onOpenDetails={onOpenDetails}
        />
      )}
    </div>
  )
}
