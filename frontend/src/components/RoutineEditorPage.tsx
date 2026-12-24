import type { ReactNode } from 'react'
import type { Exercise, RoutineExercise } from '../lib/types'
import { RoutineEditor } from './RoutineUI'
import { EmptyState, BackButton, MobileHeader } from './ui'

type RoutineEditorExercise = RoutineExercise & {
  exercise: Exercise | null
  minReps: string
  maxReps: string
  targetRpe: string
}

type RoutineEditorDraft = {
  name: string
  notes: string
  exercises: RoutineEditorExercise[]
}

type RoutineEditorPageProps = {
  mode: 'new' | 'edit'
  banners: ReactNode
  draft: RoutineEditorDraft | null
  isSaving: boolean
  onBack: () => void
  onNameChange: (value: string) => void
  onNotesChange: (value: string) => void
  onAddExercise: () => void
  onSave: () => void
  onCancel: () => void
  onRemoveExercise: (id: string) => void
  onMoveExercise: (id: string, direction: -1 | 1) => void
  onExerciseFieldChange: (id: string, patch: Partial<Pick<RoutineEditorExercise, 'target_sets' | 'minReps' | 'maxReps' | 'targetRpe'>>) => void
}

export function RoutineEditorPage({
  mode,
  banners,
  draft,
  isSaving,
  onBack,
  onNameChange,
  onNotesChange,
  onAddExercise,
  onSave,
  onCancel,
  onRemoveExercise,
  onMoveExercise,
  onExerciseFieldChange,
}: RoutineEditorPageProps) {
  return (
    <div className="space-y-4">
      <MobileHeader title={mode === 'new' ? 'New routine' : 'Edit routine'} leftAction={<BackButton onClick={onBack} />} />
      {banners}
      {draft ? (
        <RoutineEditor
          name={draft.name}
          notes={draft.notes}
          exercises={draft.exercises}
          isSaving={isSaving}
          onNameChange={onNameChange}
          onNotesChange={onNotesChange}
          onAddExercise={onAddExercise}
          onSave={onSave}
          onCancel={onCancel}
          onRemoveExercise={onRemoveExercise}
          onMoveExercise={onMoveExercise}
          onExerciseFieldChange={onExerciseFieldChange}
        />
      ) : (
        <EmptyState
          title="Opening routine"
          description="Loading exercises…"
        />
      )}
    </div>
  )
}
