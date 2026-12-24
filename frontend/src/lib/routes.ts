export type Route =
  | { name: 'home'; pathname: '/' }
  | { name: 'workout'; pathname: '/workout' }
  | { name: 'active-workout'; pathname: '/workout/active' }
  | { name: 'analytics'; pathname: '/analytics' }
  | { name: 'exercises'; pathname: '/exercises' }
  | { name: 'profile'; pathname: '/profile' }
  | { name: 'login'; pathname: '/login' }
  | { name: 'oauth-consent'; pathname: '/oauth/consent' }
  | { name: 'routine-new'; pathname: '/routines/new' }
  | { name: 'routine-edit'; pathname: string; routineId: string }

export function parseRoute(pathname: string): Route {
  if (pathname === '/workout') return { name: 'workout', pathname }
  if (pathname === '/workout/active') return { name: 'active-workout', pathname }
  if (pathname === '/analytics') return { name: 'analytics', pathname }
  if (pathname === '/exercises') return { name: 'exercises', pathname }
  if (pathname === '/profile') return { name: 'profile', pathname }
  if (pathname === '/login') return { name: 'login', pathname }
  if (pathname === '/oauth/consent') return { name: 'oauth-consent', pathname }
  if (pathname === '/routines/new') return { name: 'routine-new', pathname }

  const routineMatch = pathname.match(/^\/routines\/([^/]+)\/edit$/)
  if (routineMatch) return { name: 'routine-edit', pathname, routineId: routineMatch[1] }

  return { name: 'home', pathname: '/' }
}
