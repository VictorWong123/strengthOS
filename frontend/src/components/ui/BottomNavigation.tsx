// Fixed bottom navigation for primary app sections.
import { BarChart3, Dumbbell, House, type LucideIcon, UserRound } from 'lucide-react'
import { cn } from './utils'

type NavItem = {
  label: string
  href: string
  icon: LucideIcon
}

type BottomNavigationProps = {
  currentPath: string
  onNavigate: (href: string) => void
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Home', href: '/', icon: House },
  { label: 'Workout', href: '/workout', icon: Dumbbell },
  { label: 'Analytics', href: '/analytics', icon: BarChart3 },
  { label: 'Profile', href: '/profile', icon: UserRound },
]

export function BottomNavigation({ currentPath, onNavigate }: BottomNavigationProps) {
  const section = currentPath === '/exercises' || currentPath.startsWith('/routines/') ? '/workout' : currentPath
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 mx-auto h-nav max-w-app border-t border-app-border bg-surface-card pt-1">
      <ul className="grid grid-cols-4">
        {NAV_ITEMS.map(({ label, href, icon: Icon }) => {
          const active = section === href || section.startsWith(`${href}/`)
          return (
            <li key={href}>
              <button
                type="button"
                className={cn(
                  'touch-target flex h-14 w-full flex-col items-center justify-center text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-blue',
                  active ? 'font-semibold text-accent-blue' : 'text-text-muted active:bg-surface-input',
                )}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(href)}
              >
                <Icon size={22} strokeWidth={active ? 2.5 : 1.8} className="mb-1" aria-hidden="true" />
                <span>{label}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
