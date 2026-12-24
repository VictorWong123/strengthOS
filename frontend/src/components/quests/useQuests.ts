import { useCallback, useEffect, useRef, useState } from 'react'
import { nextReset, type ItemId, type QuestState } from '../../lib/quests'
import { supabase } from '../../lib/supabase'

// SessionApp is keyed by account. Keep a snapshot while navigating and let
// Postgres reconcile all credits, prices and ownership on every refresh.
export function useQuests(page: string) {
  const [data, setData] = useState<QuestState | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [receipt, setReceipt] = useState<QuestState | null>(null)
  const request = useRef(0)

  const sync = useCallback(async (item?: ItemId) => {
    const id = ++request.current
    const result = await supabase.rpc('sync_workout_quests', {
      p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      p_item: item ?? null,
    })
    if (id !== request.current) return null
    const state = result.data as QuestState | null
    setFailed(!state && !item)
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
    if (!home || saving) return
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
  }, [home, resetDelay, saving, sync])

  async function equip(item: ItemId) {
    setSaving(true)
    try {
      // A failed response can mean a lost acknowledgement or a purchase
      // from another device. Reconcile before offering to spend again.
      const result = await sync(item) ?? await sync()
      return result?.top === item || result?.bottom === item
    } finally {
      setSaving(false)
    }
  }

  async function afterWorkout() {
    setReceipt(await sync())
  }

  return { data, failed, saving, receipt, afterWorkout, equip, detailsOpen, setDetailsOpen, retry: () => void sync() }
}

export type Quests = ReturnType<typeof useQuests>
