// Worn items are a caption for the model. Only the profile link is interactive.
import { wornItems, type Outfit } from '../../lib/quests'
import { TextButton } from '../ui'
import { Garment } from './Garment'

export function CurrentOutfit({ outfit, onSetAvatar }: { outfit: Outfit; onSetAvatar?: () => void }) {
  return (
    <section className="mt-3 text-center" aria-label="Current outfit">
      <ul className="flex items-center justify-center gap-5 min-[375px]:gap-7">
        {wornItems(outfit).map(({ id, name }) => (
          <li key={id} className="flex items-center gap-1.5 text-sm font-medium text-text-secondary">
            <Garment item={id} />
            {name}
          </li>
        ))}
      </ul>
      {onSetAvatar ? (
        <TextButton aria-label="Set avatar gender in Profile" onClick={onSetAvatar}>Set avatar</TextButton>
      ) : null}
    </section>
  )
}
