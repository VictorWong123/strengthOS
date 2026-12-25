// A blank draft is writable only after a successful read confirms there is no profile.
import { useEffect, useState } from 'react'
import { draftToProfilePayload, EMPTY_PROFILE_DRAFT, profileToDraft, type ProfileDraft, type ProfileRow } from '../../lib/profile'
import { supabase } from '../../lib/supabase'
import { ErrorState, type StatusMessage } from '../ui'
import { AccountSection } from './AccountSection'
import { TrainingDetails } from './TrainingDetails'

const PROFILE_COLUMNS = 'id, display_name, first_name, last_name, gender, age, body_weight_lbs, height_inches, training_goal, training_experience, limitations'

type ProfileFormProps = {
  userId: string
  email: string
  onStatus: (status: StatusMessage | null) => void
}

type ProfileState =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; draft: ProfileDraft; exists: boolean }

export function ProfileForm({ userId, email, onStatus }: ProfileFormProps) {
  const [profile, setProfile] = useState<ProfileState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS)
        .eq('id', userId).limit(1).abortSignal(controller.signal)
      if (controller.signal.aborted) return
      if (error || !Array.isArray(data)) {
        setProfile({ status: 'error' })
        return
      }
      const row = data[0] as ProfileRow | undefined
      setProfile({ status: 'ready', exists: !!row, draft: row ? profileToDraft(row) : EMPTY_PROFILE_DRAFT })
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setProfile({ status: 'error' })
    })
    return () => controller.abort()
  }, [userId, attempt])

  function updateDraft(patch: Partial<ProfileDraft>) {
    setProfile((current) => current.status === 'ready'
      ? { ...current, draft: { ...current.draft, ...patch } }
      : current)
  }

  async function saveProfile() {
    if (profile.status !== 'ready' || isSaving) return
    const payload = draftToProfilePayload(profile.draft)
    if (!payload.ok) return onStatus({ tone: 'warning', message: payload.message })

    setIsSaving(true)
    try {
      const fields = { ...payload.value, updated_at: new Date().toISOString() }
      // A profile created by a different session since the read must not be overwritten.
      const write = profile.exists
        ? supabase.from('profiles').update(fields).eq('id', userId)
        : supabase.from('profiles').insert({ id: userId, ...fields })
      const { error } = await write.select('id').single()
      if (error) return onStatus({ tone: 'danger', message: error.message })
      setProfile((current) => current.status === 'ready' ? { ...current, exists: true } : current)
      onStatus(null)
    } catch {
      onStatus({ tone: 'danger', message: 'Could not save your profile. Please try again.' })
    } finally {
      setIsSaving(false)
    }
  }

  if (profile.status === 'error') {
    return (
      <ErrorState
        title="Could not load your profile"
        description="Your saved details are unchanged. Retry to edit them."
        onRetry={() => {
          setProfile({ status: 'loading' })
          setAttempt((value) => value + 1)
        }}
      />
    )
  }

  const draft = profile.status === 'ready' ? profile.draft : EMPTY_PROFILE_DRAFT
  const isLoading = profile.status !== 'ready'
  return (
    <>
      <AccountSection email={email} draft={draft} isLoading={isLoading} onChange={updateDraft} />
      <TrainingDetails
        draft={draft}
        isLoading={isLoading}
        isSaving={isSaving}
        onChange={updateDraft}
        onSave={() => void saveProfile()}
      />
    </>
  )
}
