// Commands for the selected routine's options sheet.
import { DeleteTextButton } from '../ui'

const ACTION_LAYOUT = 'touch-target flex w-full items-center gap-3 rounded-button bg-surface-input px-4 py-3 text-left text-base font-medium'

type RoutineActionListProps = {
  onEdit: () => void
  onDuplicate: () => void
  onDelete: () => void
}

export function RoutineActionList({ onEdit, onDuplicate, onDelete }: RoutineActionListProps) {
  const actions = [
    { label: 'Edit', onClick: onEdit },
    { label: 'Duplicate', onClick: onDuplicate },
  ]

  return (
    <div className="space-y-2">
      {actions.map(({ label, onClick }) => (
        <button
          key={label}
          type="button"
          className={`${ACTION_LAYOUT} text-text-primary transition active:bg-surface-elevated disabled:pointer-events-none disabled:opacity-40`}
          onClick={onClick}
        >
          <span>{label}</span>
        </button>
      ))}
      <DeleteTextButton
        label="Delete"
        onClick={onDelete}
        className={`${ACTION_LAYOUT} active:bg-surface-elevated`}
      />
    </div>
  )
}
