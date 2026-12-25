// Section headings share one type scale and spacing for supporting text.
import type { ComponentProps, ReactNode } from 'react'
import { cn } from './utils'

type SectionHeaderProps = ComponentProps<'h2'> & {
  subtitle?: ReactNode
}

export function SectionHeader({ children, subtitle, className, ...props }: SectionHeaderProps) {
  const heading = <h2 className={cn('text-xl font-semibold tracking-tight', className)} {...props}>{children}</h2>
  if (subtitle == null) return heading

  return (
    <div className="min-w-0">
      {heading}
      <p className="mt-1 break-words text-sm text-text-secondary">{subtitle}</p>
    </div>
  )
}
