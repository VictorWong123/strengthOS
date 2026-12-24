import type { ReactNode } from 'react'
import type { RoutineDraft } from '../lib/routineDraft'
import { RoutineEditor, type RoutineEditorProps } from './routines/RoutineEditor'
import { BackButton, EmptyState, MobileHeader } from './ui'

type RoutineEditorPageProps = Omit<RoutineEditorProps, 'draft'> & {
  mode: 'new' | 'edit'
  banners: ReactNode
  draft: RoutineDraft | null
  onBack: () => void
}

export function RoutineEditorPage({ mode, banners, draft, onBack, ...editorProps }: RoutineEditorPageProps) {
  return (
    <div className="space-y-4">
      <MobileHeader title={mode === 'new' ? 'New routine' : 'Edit routine'} leftAction={<BackButton onClick={onBack} />} />
      {banners}
      {draft ? (
        <RoutineEditor draft={draft} {...editorProps} />
      ) : (
        <EmptyState title="Opening routine" description="Loading exercises…" />
      )}
    </div>
  )
}
