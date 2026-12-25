import type { ReactNode } from 'react'
import { WorkoutLogger, type WorkoutLoggerProps } from './WorkoutLogger'
import { MobileHeader } from './ui'

type ActiveWorkoutPageProps = WorkoutLoggerProps & { banners: ReactNode }

export function ActiveWorkoutPage({ banners, ...loggerProps }: ActiveWorkoutPageProps) {
  return (
    <div className="space-y-2">
      <MobileHeader title="Active workout" />
      {banners}
      <WorkoutLogger {...loggerProps} />
    </div>
  )
}
