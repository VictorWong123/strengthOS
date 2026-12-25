import { useEffect, useState } from 'react'
import { DismissibleBanner, type StatusMessage } from '../ui'

type Props = {
  status: StatusMessage | null
  onDismiss: () => void
}

export function SessionBanners({ status, onDismiss }: Props) {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  return (
    <div className="space-y-3 empty:hidden">
      {!isOnline ? (
        <DismissibleBanner tone="warning">
          You are offline. Existing workout data stays visible, but edits will fail until the connection returns.
        </DismissibleBanner>
      ) : null}
      {status ? (
        <DismissibleBanner tone={status.tone} onDismiss={onDismiss}>
          {status.message}
        </DismissibleBanner>
      ) : null}
    </div>
  )
}
