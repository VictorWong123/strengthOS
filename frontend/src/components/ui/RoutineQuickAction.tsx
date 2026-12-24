// Secondary actions for building or browsing a routine.
import type { LucideIcon } from 'lucide-react'
import { TextButton } from './TextButton'

type QuickActionProps = {
  title: string
  icon: LucideIcon
  onClick: () => void
}

export function RoutineQuickAction({ title, icon: Icon, onClick }: QuickActionProps) {
  return (
    <TextButton className="gap-1.5 px-1" onClick={onClick}>
      <Icon size={18} aria-hidden="true" />{title}
    </TextButton>
  )
}
