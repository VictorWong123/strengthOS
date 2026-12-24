import { Plus, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { RoutineList, type RoutineListProps } from './routines/RoutineList'
import { MobileHeader, PrimaryButton, RoutineQuickAction } from './ui'

type WorkoutPageProps = RoutineListProps & {
  banners: ReactNode
  onNavigate: (pathname: string) => void
  onStartEmptyWorkout: () => void
}

export function WorkoutPage({ banners, onNavigate, onStartEmptyWorkout, ...routineProps }: WorkoutPageProps) {
  return (
    <div className="space-y-4">
      <MobileHeader title="Workout" />
      {banners}
      <div className="space-y-1">
        <PrimaryButton className="w-full" onClick={onStartEmptyWorkout}>
          Start empty workout
        </PrimaryButton>
        <div className="flex flex-wrap justify-between gap-x-2">
          <RoutineQuickAction title="New routine" icon={Plus} onClick={() => onNavigate('/routines/new')} />
          <RoutineQuickAction title="Exercises" icon={Search} onClick={() => onNavigate('/exercises')} />
        </div>
      </div>
      <RoutineList {...routineProps} />
    </div>
  )
}
