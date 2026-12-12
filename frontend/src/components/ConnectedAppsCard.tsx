// Shows OAuth clients connected to StrengthOS and controls their import grants.
import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Bot } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { SecondaryButton, SurfaceCard } from './ui'

type StatusMessage = {
  tone: 'warning' | 'danger' | 'success'
  message: string
}

type OAuthGrant = {
  client: { id: string; name: string }
}

type ImportPermission = {
  client_id: string
  can_import: boolean
}

type ConnectedAppsCardProps = {
  session: Session
  onStatus: (status: StatusMessage) => void
}

export function ConnectedAppsCard({ session, onStatus }: ConnectedAppsCardProps) {
  const [grants, setGrants] = useState<OAuthGrant[]>([])
  const [permissions, setPermissions] = useState<Map<string, boolean>>(new Map())
  const [pendingClientId, setPendingClientId] = useState<string | null>(null)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    let active = true
    void loadConnectedApps(() => active)
    return () => { active = false }
  }, [session.user.id])

  async function loadConnectedApps(isActive: () => boolean = () => true) {
    setLoadState('loading')
    const [{ data: grantRows, error: grantError }, { data: permissionRows, error: permissionError }] = await Promise.all([
      supabase.auth.oauth.listGrants(),
      supabase.from('mcp_import_permissions').select('client_id, can_import').eq('user_id', session.user.id),
    ])
    if (!isActive()) return
    if (grantError || permissionError) {
      setLoadState('error')
      onStatus({ tone: 'danger', message: 'Connected AI apps could not be loaded.' })
      return
    }
    setGrants((grantRows ?? []) as OAuthGrant[])
    setPermissions(new Map(((permissionRows ?? []) as ImportPermission[]).map((item) => [item.client_id, item.can_import])))
    setLoadState('ready')
  }

  async function setImportAccess(grant: OAuthGrant, canImport: boolean) {
    setPendingClientId(grant.client.id)
    const { error } = await supabase.from('mcp_import_permissions').upsert({
      user_id: session.user.id,
      client_id: grant.client.id,
      client_name: grant.client.name || 'Connected AI app',
      can_import: canImport,
      updated_at: new Date().toISOString(),
    })
    setPendingClientId(null)
    if (error) {
      onStatus({ tone: 'danger', message: 'Import access could not be updated.' })
      return
    }
    setPermissions((current) => new Map(current).set(grant.client.id, canImport))
    onStatus({ tone: 'success', message: canImport ? 'Workout imports enabled.' : 'Workout imports disabled.' })
  }

  return (
    <SurfaceCard className="space-y-4">
      <div className="flex items-start gap-3">
        <Bot className="mt-1 h-5 w-5 text-accent-blue" aria-hidden="true" />
        <div>
          <h2 className="text-xl font-semibold">Connected AI apps</h2>
          <p className="mt-1 text-sm text-text-secondary">Choose which connected apps can add completed workouts.</p>
        </div>
      </div>
      {loadState === 'loading' ? <p className="text-sm text-text-secondary">Loading connected apps…</p> : null}
      {loadState === 'error' ? (
        <div className="space-y-2">
          <p className="text-sm text-text-secondary">Connected apps are unavailable.</p>
          <SecondaryButton onClick={() => void loadConnectedApps()}>Try again</SecondaryButton>
        </div>
      ) : null}
      {loadState === 'ready' && grants.length ? grants.map((grant) => {
        const enabled = permissions.get(grant.client.id) ?? false
        const clientName = grant.client.name || 'Connected AI app'
        return (
          <div key={grant.client.id} className="flex items-center justify-between gap-3 rounded-xl bg-surface-input px-3 py-3">
            <div className="min-w-0">
              <p className="truncate font-medium" title={clientName}>{clientName}</p>
              <p className="text-xs text-text-muted">Workout imports {enabled ? 'enabled' : 'disabled'}</p>
            </div>
            <SecondaryButton
              aria-label={`${enabled ? 'Disable' : 'Enable'} workout imports for ${clientName}`}
              disabled={pendingClientId === grant.client.id}
              onClick={() => void setImportAccess(grant, !enabled)}
            >
              {enabled ? 'Disable' : 'Enable'}
            </SecondaryButton>
          </div>
        )
      }) : null}
      {loadState === 'ready' && !grants.length ? <p className="text-sm text-text-secondary">No AI apps are connected yet.</p> : null}
    </SurfaceCard>
  )
}
