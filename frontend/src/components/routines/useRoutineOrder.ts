import { useEffect, useState } from 'react'
import { loadRoutineOrder, mergeRoutineOrder, persistRoutineOrder } from '../../lib/routineOrder'

// Only explicit changes should write preferences. Loading the server list just
// reconciles saved IDs with additions and removals from other devices.
export function useRoutineOrder(userId: string) {
  const [{ ids, idsToPersist }, setOrder] = useState<{ ids: string[]; idsToPersist: string[] | null }>(
    () => ({ ids: loadRoutineOrder(userId), idsToPersist: null }),
  )

  useEffect(() => {
    if (idsToPersist) persistRoutineOrder(userId, idsToPersist)
  }, [idsToPersist, userId])

  function reconcileOrder(available: string[]) {
    setOrder((current) => ({ ...current, ids: mergeRoutineOrder(current.ids, available) }))
  }

  function updateOrder(update: (current: string[]) => string[]) {
    setOrder((current) => {
      const next = update(current.ids)
      return { ids: next, idsToPersist: next }
    })
  }

  return { routineOrder: ids, reconcileOrder, updateOrder }
}
