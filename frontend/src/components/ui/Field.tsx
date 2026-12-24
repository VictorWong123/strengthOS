// Label wrapper for a single form control.
import type { ReactNode } from 'react'

type FieldProps = {
  label: string
  children: ReactNode
  inline?: boolean
}

export function Field({ label, children, inline = false }: FieldProps) {
  return (
    <label className={inline ? 'flex items-center gap-3' : 'block space-y-2'}>
      <span className="block shrink-0 text-sm font-medium text-text-secondary">{label}</span>
      {children}
    </label>
  )
}
