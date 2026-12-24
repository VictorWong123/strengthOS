// A single, unframed model on Home serves as both the avatar and the fitting room.
import { useState } from 'react'
import { tryOn, type ItemId } from '../../lib/quests'
import { LoadingSkeleton, TextButton } from '../ui'
import { Avatar } from './Avatar'
import { QuestButton } from './QuestButton'
import { Wardrobe } from './Wardrobe'
import type { Quests } from './useQuests'

export function HomeAvatar({ quests, onOpenProfile }: { quests: Quests; onOpenProfile: () => void }) {
  const [preview, setPreview] = useState<ItemId | null>(null)
  const { data, failed, retry } = quests
  return (
    <>
      {failed ? (
        <div role="status" className="flex items-center justify-between text-sm text-text-secondary">
          Quests couldn’t refresh. <TextButton onClick={retry}>Retry</TextButton>
        </div>
      ) : null}
      {data ? (
        <>
          <div>
            <Avatar gender={data.gender} outfit={preview ? tryOn(data, preview) : data} />
            <Wardrobe
              state={data}
              preview={preview}
              onPreview={setPreview}
              saving={quests.saving}
              equip={quests.equip}
              onOpenProfile={onOpenProfile}
            />
          </div>
          <QuestButton state={data} open={quests.detailsOpen} setOpen={quests.setDetailsOpen} />
        </>
      ) : !failed ? (
        <div aria-label="Loading avatar and quests" role="status" className="space-y-4">
          <LoadingSkeleton className="mx-auto h-[clamp(192px,min(40svh,100svh_-_376px),380px)] w-28 rounded-full" />
          <LoadingSkeleton className="h-28" />
          <LoadingSkeleton className="h-16" />
        </div>
      ) : null}
    </>
  )
}
