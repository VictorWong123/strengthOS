import type { StatusMessage } from '../ui'
import type { TrainingData } from './useTrainingData'

// Session-scoped dependencies shared by workout and routine actions.
export type ActionContext = {
  userId: string
  data: TrainingData
  navigate: (path: string) => void
  setStatus: (status: StatusMessage | null) => void
  reportError: (error: { message: string }) => void
}
