import { useCallback, useEffect, useRef, useState } from 'react'
import { nextReset, type QuestState } from '../../lib/quests'
import { supabase } from '../../lib/supabase'

// SessionApp is keyed by account. Postgres reconciles quest credits on refresh.
export function useQuests(page: string) {
  const [data, setData] = useState<QuestState | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const [receipt, setReceipt] = useState<QuestState | null>(null)
  const request = useRef(0)

  const sync = useCallback(async (reviewedWorkoutId?: string) => {
    const id = ++request.current
    const result = await supabase.rpc('sync_workout_quests', {
      p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      p_reviewed_workout_id: reviewedWorkoutId,
    })
    if (id !== request.current) return null
    const state = result.data as QuestState | null
    setFailed(!state)
    if (state) setData(state)
    return state
  }, [])

  const home = page === 'home'
  useEffect(() => {
    if (page !== 'workout') setReceipt(null)
    if (home) void sync()
    else setDetailsOpen(false)
    return () => {
      // A delayed completion response must not reappear on a later visit.
      if (page === 'workout') request.current++
    }
  }, [home, page, sync])

  const resetDelay = data && nextReset(data) - Date.parse(data.asOf)
  useEffect(() => {
    if (!home) return
    const timer = resetDelay && resetDelay > 0
      ? window.setTimeout(() => void sync(), resetDelay + 1000)
      : undefined
    function refresh() {
      if (!document.hidden) void sync()
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [home, resetDelay, sync])

  async function afterWorkout() {
    setReceipt(await sync())
  }

  return {
    data, failed, receipt, afterWorkout, detailsOpen, setDetailsOpen,
    retry: () => void sync(),
    reviewWorkout: (workoutId: string) => void sync(workoutId),
  }
}

export type Quests = ReturnType<typeof useQuests>
