import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { ConnectedAppsCard } from './ConnectedAppsCard'
import { DeleteAccountCard } from './profile/DeleteAccountCard'
import { ProfileForm } from './profile/ProfileForm'
import { MobileHeader, SecondaryButton, type StatusMessage } from './ui'

type ProfilePageProps = {
  session: Session
  banners: ReactNode
  onStatus: (status: StatusMessage | null) => void
}

export function ProfilePage({ session, banners, onStatus }: ProfilePageProps) {
  return (
    <div className="space-y-4">
      <MobileHeader title="Profile" />
      {banners}
      <ProfileForm key={session.user.id} userId={session.user.id} email={session.user.email ?? ''} onStatus={onStatus} />
      <SecondaryButton className="w-full" onClick={() => supabase.auth.signOut()}>
        Log out
      </SecondaryButton>
      <ConnectedAppsCard key={session.user.id} session={session} onStatus={onStatus} />
      <DeleteAccountCard session={session} onStatus={onStatus} />
    </div>
  )
}
