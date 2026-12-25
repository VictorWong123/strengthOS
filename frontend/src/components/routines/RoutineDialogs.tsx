import { BottomSheet, ConfirmDialog, PrimaryButton, SecondaryButton } from '../ui'
import { RoutineActionList } from './RoutineActionList'
import type { useRoutineList } from './useRoutineList'

type Props = ReturnType<typeof useRoutineList>['dialogs']

export function RoutineDialogs({
  selectedRoutine, routineToDelete, closeMenu, openRoutineForEdit, duplicateRoutine, setRoutineToDelete, deleteRoutine,
}: Props) {
  return (
    <>
      <BottomSheet
        open={Boolean(selectedRoutine)}
        onClose={closeMenu}
        title={selectedRoutine?.name ?? 'Routine actions'}
      >
        {selectedRoutine ? (
          <RoutineActionList
            onEdit={() => openRoutineForEdit(selectedRoutine.id)}
            onDuplicate={() => void duplicateRoutine(selectedRoutine)}
            onDelete={() => setRoutineToDelete(selectedRoutine)}
          />
        ) : null}
      </BottomSheet>

      <ConfirmDialog
        open={Boolean(routineToDelete)}
        onClose={() => setRoutineToDelete(null)}
        title="Delete routine?"
        description={`This will remove ${routineToDelete?.name ?? 'this routine'} and its exercises.`}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <SecondaryButton onClick={() => setRoutineToDelete(null)}>Cancel</SecondaryButton>
            <PrimaryButton className="bg-accent-danger active:bg-red-800" onClick={() => void deleteRoutine()}>
              Delete
            </PrimaryButton>
          </div>
        }
      >
        <p className="text-sm text-text-secondary">This action cannot be undone.</p>
      </ConfirmDialog>
    </>
  )
}
