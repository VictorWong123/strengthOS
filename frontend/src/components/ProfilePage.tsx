// Load and save one profile draft shared by the account and training sections.
import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { draftToProfilePayload, EMPTY_PROFILE_DRAFT, profileToDraft, type ProfileDraft, type ProfileRow } from '../lib/profile'
import { supabase } from '../lib/supabase'
import { ConnectedAppsCard } from './ConnectedAppsCard'
import { AccountSection } from './profile/AccountSection'
import { DeleteAccountCard } from './profile/DeleteAccountCard'
import { TrainingDetails } from './profile/TrainingDetails'
import { MobileHeader, SecondaryButton, type StatusMessage } from './ui'

const PROFILE_COLUMNS = 'id, display_name, first_name, last_name, gender, age, body_weight_lbs, height_inches, training_goal, training_experience, limitations'

type ProfilePageProps = {
  session: Session | null
  banners: ReactNode
  onStatus: (status: StatusMessage | null) => void
}

export function ProfilePage({ session, banners, onStatus }: ProfilePageProps) {
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY_PROFILE_DRAFT)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!session) {
      setDraft(EMPTY_PROFILE_DRAFT)
      return
    }
    void loadProfile(session.user.id)
  }, [session?.user.id])

  async function loadProfile(userId: string) {
    setIsLoading(true)

    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', userId)
      .limit(1)

    setIsLoading(false)

    if (error) {
      onStatus({ tone: 'danger', message: error.message })
      return
    }

    const profile = data?.[0] as ProfileRow | undefined
    setDraft(profile ? profileToDraft(profile) : EMPTY_PROFILE_DRAFT)
  }

  async function saveProfile() {
    if (!session) return

    const profilePayload = draftToProfilePayload(draft)
    if (!profilePayload.ok) {
      onStatus({ tone: 'warning', message: profilePayload.message })
      return
    }

    setIsSaving(true)
    const { error } = await supabase
      .from('profiles')
      .upsert({
        id: session.user.id,
        ...profilePayload.value,
        updated_at: new Date().toISOString(),
      })
      .select(PROFILE_COLUMNS)
      .single()

    setIsSaving(false)

    if (error) {
      onStatus({ tone: 'danger', message: error.message })
      return
    }

    onStatus(null)
  }

  function updateDraft(patch: Partial<ProfileDraft>) {
    setDraft((current) => ({ ...current, ...patch }))
  }

  return (
    <div className="space-y-4">
      <MobileHeader title="Profile" />
      {banners}
      <AccountSection email={session?.user.email ?? ''} draft={draft} isLoading={isLoading} onChange={updateDraft} />
      <TrainingDetails
        draft={draft}
        isLoading={isLoading}
        isSaving={isSaving}
        onChange={updateDraft}
        onSave={() => void saveProfile()}
      />
      <SecondaryButton className="w-full" onClick={() => supabase.auth.signOut()}>
        Log out
      </SecondaryButton>
      {session ? <ConnectedAppsCard key={session.user.id} session={session} onStatus={onStatus} /> : null}
      <DeleteAccountCard session={session} onStatus={onStatus} />
    </div>
  )
}
