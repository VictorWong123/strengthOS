import { useEffect, useState } from 'react'
import { TextButton } from '../ui'
import { formatRestDuration } from './formatters'

export function RestTimer({ endAt, onClear }: { endAt: number; onClear: () => void }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const update = () => setNow(Date.now())
    const timer = window.setInterval(update, 1000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  const remainingMs = Math.max(0, endAt - now)
  const seconds = Math.ceil(remainingMs / 1000)

  useEffect(() => {
    if (remainingMs > 0) return
    onClear()
  }, [onClear, remainingMs])

  if (!remainingMs) return null

  return (
    <div className="flex items-center justify-between rounded-button border border-accent-done/20 bg-surface-success px-4 py-3 text-sm">
      <div>
        <div className="font-semibold text-accent-done">Rest timer running</div>
        <div className="text-text-secondary">{formatRestDuration(seconds)} remaining</div>
      </div>
      <TextButton onClick={onClear} className="text-accent-done">End rest</TextButton>
    </div>
  )
}
