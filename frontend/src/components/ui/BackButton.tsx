// Back control for screens reached from a tab.
import { ChevronLeft } from 'lucide-react'
import { TextButton } from './TextButton'

export function BackButton({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return (
    <TextButton className="-ml-2" onClick={onClick} aria-label={label}>
      <ChevronLeft size={24} aria-hidden="true" />
    </TextButton>
  )
}
