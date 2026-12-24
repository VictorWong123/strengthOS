// Mirror the two garments on the model, including previously saved outfits.
import { UserRoundPen } from 'lucide-react'
import { wornItems, type Outfit } from '../../lib/quests'
import { TextButton } from '../ui'
import { Garment } from './Garment'

export function CurrentOutfit({ outfit, onSetAvatar }: { outfit: Outfit; onSetAvatar?: () => void }) {
  return (
    <section className="mt-1" aria-label="Current outfit">
      <div className="flex min-h-11 items-center justify-between gap-1">
        <h2 className="text-lg font-semibold">Outfit</h2>
        {onSetAvatar ? (
          <TextButton className="gap-1 px-1 text-xs" aria-label="Set avatar gender in Profile" onClick={onSetAvatar}>
            <UserRoundPen size={15} /> Set avatar
          </TextButton>
        ) : null}
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {wornItems(outfit).map(({ id, name }) => (
          <li key={id} className="flex items-center gap-2 rounded-button bg-surface-card p-3 text-sm font-semibold shadow-card">
            <Garment item={id} />
            {name}
          </li>
        ))}
      </ul>
    </section>
  )
}
