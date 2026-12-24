// Tap to try on one piece at a time. Only an explicit confirmation spends points.
import { useEffect, useRef, useState } from 'react'
import { Check, LockKeyhole, UserRoundPen, X } from 'lucide-react'
import { clothes, type ItemId, type QuestState } from '../../lib/quests'
import { PrimaryButton, TextButton, cn } from '../ui'
import { Garment } from './Garment'
import { Points } from './Points'

type WardrobeProps = {
  state: QuestState
  preview: ItemId | null
  onPreview: (item: ItemId | null) => void
  saving: boolean
  equip: (item: ItemId) => Promise<boolean>
  onOpenProfile: () => void
}

export function Wardrobe({ state, preview, onPreview, saving, equip, onOpenProfile }: WardrobeProps) {
  const [message, setMessage] = useState('')
  const previewRow = useRef<HTMLDivElement>(null)
  const garmentButton = useRef<HTMLButtonElement | null>(null)
  const wearing = (id: ItemId) => id === state.top || id === state.bottom
  const owned = preview && state.owned.includes(preview)
  const price = preview && !owned ? state.catalog[preview].price : 0
  const shortfall = price - state.balance

  useEffect(() => {
    if (preview) {
      previewRow.current?.scrollIntoView({ block: 'nearest' })
    } else if (garmentButton.current) {
      garmentButton.current.focus({ preventScroll: true })
      garmentButton.current = null
    }
  }, [preview])

  function select(item: ItemId | null) {
    setMessage('')
    onPreview(item === preview || (item && wearing(item)) ? null : item)
  }

  async function confirm(item: ItemId) {
    setMessage('')
    if (await equip(item)) {
      onPreview(null)
      setMessage(`${clothes[item]} equipped`)
    } else {
      setMessage('Couldn’t save this outfit. Please try again.')
    }
  }

  return (
    <section className="mt-1">
      <div className="flex min-h-11 items-center justify-between gap-1">
        <h2 className="text-lg font-semibold">Outfit</h2>
        {!state.gender ? (
          <TextButton className="-my-1 gap-1 px-1 text-xs" aria-label="Set avatar gender in Profile" onClick={onOpenProfile}>
            <UserRoundPen size={15} /> Set avatar
          </TextButton>
        ) : (
          <span className="text-xs text-text-secondary">Tap to try on</span>
        )}
      </div>
      <div className="grid grid-cols-4 gap-1.5 min-[375px]:gap-2">
        {(Object.keys(clothes) as ItemId[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={preview === id}
            aria-label={`${clothes[id]}, ${wearing(id) ? 'equipped' : state.owned.includes(id) ? 'owned' : `${state.catalog[id].price} points`}`}
            disabled={saving}
            onClick={(event) => {
              garmentButton.current = event.currentTarget
              select(id)
            }}
            className={cn(
              'relative flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-button border-2 border-transparent bg-surface-card py-1 shadow-card transition active:scale-95',
              wearing(id) && 'border-blue-100 bg-surface-blue',
              preview === id && 'border-accent-blue bg-surface-blue',
            )}
          >
            <Garment item={id} />
            {wearing(id) ? (
              <span className="absolute right-0.5 top-0.5 rounded-full bg-accent-blue p-0.5 text-white">
                <Check aria-hidden="true" size={11} strokeWidth={3} />
              </span>
            ) : null}
            {state.owned.includes(id)
              ? <span className="text-[11px] font-semibold text-text-secondary min-[375px]:text-xs">{wearing(id) ? 'Equipped' : 'Owned'}</span>
              : <Points className="text-[11px] min-[375px]:text-xs" value={state.catalog[id].price} />}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {preview && !wearing(preview) ? (
          <div ref={previewRow} className="mt-2 flex scroll-mb-nav flex-wrap items-center justify-between gap-1">
            <TextButton className="gap-1 px-1 text-xs text-text-primary" aria-label="Cancel preview" disabled={saving} onClick={() => select(null)}>
              <X size={16} /> {clothes[preview]}
            </TextButton>
            {shortfall > 0 ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-text-secondary">
                <LockKeyhole size={14} /> {shortfall} more pts needed
              </span>
            ) : (
              <PrimaryButton className="min-h-11 px-3 py-2 text-xs min-[375px]:text-sm" disabled={saving} onClick={() => void confirm(preview)}>
                {saving ? 'Saving…' : owned ? 'Wear item' : `Buy & wear · ${price} pts`}
              </PrimaryButton>
            )}
          </div>
        ) : null}
        {message && shortfall <= 0 ? (
          <p className={cn('mt-2 text-center text-sm font-semibold', preview ? 'text-accent-danger' : 'text-accent-done')}>{message}</p>
        ) : null}
      </div>
    </section>
  )
}
