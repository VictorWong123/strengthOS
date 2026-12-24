// Confirmation by drag or keyboard is separate from the authenticated deletion request.
import { useRef, useState, type PointerEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { PrimaryButton, SurfaceCard, type StatusMessage } from '../ui'

const apiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '')
const CONFIRM_THRESHOLD = 0.98

type DeleteAccountCardProps = {
  session: Session | null
  onStatus: (status: StatusMessage | null) => void
}

export function DeleteAccountCard({ session, onStatus }: DeleteAccountCardProps) {
  const [deleteProgress, setDeleteProgress] = useState(0)
  const [isDeleting, setIsDeleting] = useState(false)
  const deleteSliderRef = useRef<HTMLDivElement | null>(null)
  const isDeleteConfirmed = deleteProgress >= CONFIRM_THRESHOLD
  const percent = Math.round(deleteProgress * 100)

  function startDeleteSliderDrag(event: PointerEvent<HTMLDivElement>) {
    if (isDeleting) return
    const thumb = event.currentTarget

    function clearDragHandlers() {
      thumb.onpointermove = null
      thumb.onpointerup = null
      thumb.onpointercancel = null
    }

    thumb.setPointerCapture(event.pointerId)
    updateDeleteSlider(event.clientX)
    thumb.onpointermove = (moveEvent) => updateDeleteSlider(moveEvent.clientX)
    thumb.onpointerup = (upEvent) => {
      thumb.releasePointerCapture(upEvent.pointerId)
      clearDragHandlers()
      setDeleteProgress((current) => current >= CONFIRM_THRESHOLD ? 1 : 0)
    }
    thumb.onpointercancel = () => {
      clearDragHandlers()
      setDeleteProgress(0)
    }
  }

  function updateDeleteSlider(clientX: number) {
    const track = deleteSliderRef.current
    if (!track) return
    const rect = track.getBoundingClientRect()
    setDeleteProgress(Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)))
  }

  function deletionFailed() {
    setIsDeleting(false)
    setDeleteProgress(0)
    onStatus({ tone: 'danger', message: 'Account could not be deleted.' })
  }

  async function deleteAccount() {
    if (!session || !isDeleteConfirmed) return

    setIsDeleting(true)
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
    const token = sessionData.session?.access_token
    if (sessionError || !token) {
      setIsDeleting(false)
      onStatus({ tone: 'danger', message: sessionError?.message ?? 'Sign in again before deleting your account.' })
      return
    }

    let response: Response
    try {
      response = await fetch(`${apiUrl ?? '/api'}/account`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
    } catch {
      return deletionFailed()
    }

    if (!response.ok) {
      return deletionFailed()
    }

    await supabase.auth.signOut()
  }

  return (
    <SurfaceCard className="space-y-4 border border-accent-danger/20">
      <div>
        <h2 className="text-xl font-semibold text-accent-danger">Delete account</h2>
        <p className="mt-1 text-sm text-text-secondary">This permanently removes your account and workout data.</p>
      </div>
      <div
        ref={deleteSliderRef}
        role="slider"
        tabIndex={0}
        aria-label="Confirm account deletion"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="relative h-14 touch-none rounded-button border border-app-border bg-surface-input p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent-danger focus-visible:ring-offset-2 focus-visible:ring-offset-surface-card"
        onKeyDown={(event) => {
          if (event.key === 'Home') setDeleteProgress(0)
          if (event.key === 'End') setDeleteProgress(1)
        }}
      >
        <div className="absolute inset-1 overflow-hidden rounded-[10px]">
          <div
            className="h-full bg-accent-danger/10"
            style={{ width: `${percent}%` }}
          />
        </div>
        <div className="absolute inset-0 flex items-center justify-center px-14 text-sm font-semibold text-text-secondary">
          {isDeleteConfirmed ? 'Release to confirm' : 'Drag to confirm'}
        </div>
        <div
          className="absolute left-1 top-1 h-12 w-12 cursor-grab rounded-button bg-accent-danger transition-transform"
          style={{ left: `calc(4px + ${deleteProgress * 100}% - ${deleteProgress * 56}px)` }}
          onPointerDown={startDeleteSliderDrag}
        />
      </div>
      <PrimaryButton
        className="w-full bg-accent-danger active:bg-red-800"
        disabled={!isDeleteConfirmed || isDeleting}
        onClick={() => void deleteAccount()}
      >
        {isDeleting ? 'Deleting' : 'Delete account'}
      </PrimaryButton>
    </SurfaceCard>
  )
}
