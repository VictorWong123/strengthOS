// Keep the model and the outfit row in sync with the same saved garments.
import { LoadingSkeleton, TextButton } from '../ui'
import { Avatar } from './Avatar'
import { QuestButton } from './QuestButton'
import { CurrentOutfit } from './CurrentOutfit'
import type { Quests } from './useQuests'

type HomeAvatarProps = {
  quests: Quests
  onOpenProfile: () => void
  onFindWorkout?: () => void
}

export function HomeAvatar({ quests, onOpenProfile, onFindWorkout }: HomeAvatarProps) {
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
            <Avatar gender={data.gender} outfit={data} />
            <CurrentOutfit outfit={data} onSetAvatar={data.gender ? undefined : onOpenProfile} />
          </div>
          <QuestButton state={data} open={quests.detailsOpen} setOpen={quests.setDetailsOpen} onFindWorkout={onFindWorkout} />
        </>
      ) : !failed ? (
        <div aria-label="Loading avatar and quests" role="status" className="space-y-4">
          <LoadingSkeleton className="mx-auto h-[clamp(192px,min(40svh,100svh_-_376px),380px)] w-28 rounded-full" />
          <LoadingSkeleton className="mx-auto h-8 w-48" />
          <LoadingSkeleton className="h-16" />
        </div>
      ) : null}
    </>
  )
}
