import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react'
import { parseRoute } from '../../lib/routes'

export function useNavigation(onHistoryChange: () => void) {
  const [pathname, setPathname] = useState(() => window.location.pathname)
  const route = useMemo(() => parseRoute(pathname), [pathname])
  const clearOverlays = useEffectEvent(onHistoryChange)

  useEffect(() => {
    function onPopState() {
      clearOverlays()
      setPathname(window.location.pathname)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const navigate = useCallback((nextPath: string) => {
    if (nextPath === pathname) return
    window.history.pushState({}, '', nextPath)
    setPathname(nextPath)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pathname])

  return { route, navigate }
}
