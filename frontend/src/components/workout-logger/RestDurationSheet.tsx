import { useRef } from 'react'
import { BottomSheet, PrimaryButton, SecondaryButton } from '../ui'
import { RestWheel, type RestWheelHandle } from './RestWheel'

export function RestDurationSheet({
  open,
  title,
  value,
  onClose,
  onSave,
}: {
  open: boolean
  title: string
  value: number
  onClose: () => void
  onSave: (seconds: number) => void
}) {
  const minutes = useRef<RestWheelHandle>(null)
  const seconds = useRef<RestWheelHandle>(null)

  function save() {
    if (!minutes.current || !seconds.current) return
    onSave(Math.max(1, minutes.current.readValue() * 60 + seconds.current.readValue()))
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={title}
      description="Scroll to choose minutes and seconds."
      footer={
        <div className="flex gap-3">
          <SecondaryButton className="flex-1" onClick={onClose}>
            Cancel
          </SecondaryButton>
          <PrimaryButton className="flex-1" onClick={save}>
            Set
          </PrimaryButton>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <RestWheel ref={minutes} label="Min" initialValue={Math.floor(value / 60)} />
        <RestWheel ref={seconds} label="Sec" initialValue={value % 60} />
      </div>
    </BottomSheet>
  )
}
