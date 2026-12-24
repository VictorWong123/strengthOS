// Text tile for routine and exercise shortcuts.
type QuickActionProps = {
  title: string
  description: string
  onClick: () => void
}

export function RoutineQuickAction({ title, description, onClick }: QuickActionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[76px] w-full flex-col items-start rounded-card bg-surface-card p-4 text-left shadow-card transition active:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue focus-visible:ring-offset-2 focus-visible:ring-offset-surface-card"
    >
      <span className="text-base font-semibold">{title}</span>
      <span className="mt-1 text-sm text-text-secondary">{description}</span>
    </button>
  )
}
