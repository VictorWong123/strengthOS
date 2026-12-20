import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { formatRestDuration } from './formatters'

export function RestTimer({ endAt, onClear }: { endAt: number; onClear: () => void }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const remainingMs = Math.max(0, endAt - now)
  const seconds = Math.ceil(remainingMs / 1000)

  useEffect(() => {
    if (remainingMs > 0) return
    onClear()
  }, [onClear, remainingMs])

  return (
    <div className="flex items-center justify-between rounded-2xl border border-accent-done/20 bg-surface-success px-4 py-3 text-sm">
      <div>
        <div className="font-semibold text-accent-done">Rest timer running</div>
        <div className="text-text-secondary">{formatRestDuration(seconds)} remaining</div>
      </div>
      <button type="button" onClick={onClear} className="text-text-secondary">
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}
