import { useCallback, useEffect, useRef, useState } from 'react'
import { nextReset, type QuestChange, type QuestState } from '../../lib/quests'
import { supabase } from '../../lib/supabase'

// SessionApp is keyed by account. Postgres reconciles quest credits on refresh.
export function useQuests(page: string) {
  const [data, setData] = useState<QuestState | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const [receipt, setReceipt] = useState<QuestState | null>(null)
  const request = useRef(0)
  const changing = useRef(false)
  const pending = useRef<number | null>(null)

  const sync = useCallback(async (reviewedWorkoutId?: string, change?: QuestChange) => {
    const id = ++request.current
    pending.current = id
    let state: QuestState | null = null
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
      const result = change
        ? await supabase.rpc('change_workout_quest', { p_timezone: timezone, p_change: change })
        : await supabase.rpc('sync_workout_quests', { p_timezone: timezone, p_reviewed_workout_id: reviewedWorkoutId })
      state = result.data as QuestState | null
    } catch {
      // Network failures use the same retry path as a rejected RPC.
    } finally {
      if (pending.current === id) pending.current = null
    }
    if (id !== request.current) return null
    if (!change || state) setFailed(!state)
    if (state) setData(state)
    return state
  }, [])

  // Mount, reconnect, and visibility events can arrive together. A background
  // read must never supersede an in-flight review, edit, or workout receipt.
  const refresh = useCallback(() => {
    if (pending.current !== request.current && !changing.current) void sync()
  }, [sync])

  const changeQuest = useCallback(async (change: QuestChange) => {
    if (changing.current) return false
    changing.current = true
    try {
      if (await sync(undefined, change)) return true
    } finally {
      changing.current = false
    }
    // Reload a stale board, but never replay a swap or a personal choice.
    await sync()
    return false
  }, [sync])

  const home = page === 'home'
  useEffect(() => {
    if (page !== 'workout') setReceipt(null)
    if (home) refresh()
    else setDetailsOpen(false)
    return () => {
      // A delayed completion response must not reappear on a later visit.
      if (page === 'workout') request.current++
    }
  }, [home, page, refresh])

  const resetDelay = data && nextReset(data) - Date.parse(data.asOf)
  useEffect(() => {
    if (!home) return
    const timer = resetDelay && resetDelay > 0
      ? window.setTimeout(refresh, resetDelay + 1000)
      : undefined
    function onVisible() {
      if (!document.hidden) refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', refresh)
    }
  }, [home, resetDelay, refresh])

  async function afterWorkout() {
    const state = await sync()
    if (state) setReceipt(state)
  }

  return {
    data, failed, receipt, afterWorkout, detailsOpen, setDetailsOpen, changeQuest,
    retry: refresh,
    reviewWorkout: (workoutId: string) => void sync(workoutId),
  }
}

export type Quests = ReturnType<typeof useQuests>
