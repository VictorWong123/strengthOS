// A five-row wheel with enough padding to center both 00 and 59.
import { useId, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { cn } from '../ui'

const ROW_HEIGHT = 44
const VALUES = Array.from({ length: 60 }, (_, index) => index)

export type RestWheelHandle = { readValue: () => number }

function clamp(value: number) {
  return Math.max(0, Math.min(VALUES.length - 1, value))
}

export function RestWheel({ label, initialValue, ref }: {
  label: string
  initialValue: number
  ref: Ref<RestWheelHandle>
}) {
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState(initialValue)

  function select(value: number) {
    const next = clamp(value)
    if (list.current) list.current.scrollTop = next * ROW_HEIGHT
    setSelected(next)
  }

  useLayoutEffect(() => select(initialValue), [initialValue])

  function readValue() {
    return list.current ? clamp(Math.round(list.current.scrollTop / ROW_HEIGHT)) : selected
  }

  // Set may be pressed before the browser dispatches the final scroll event.
  useImperativeHandle(ref, () => ({ readValue }))

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = readValue()
    const targets: Record<string, number> = {
      ArrowUp: current - 1, ArrowDown: current + 1,
      PageUp: current - 5, PageDown: current + 5,
      Home: 0, End: VALUES.length - 1,
    }
    if (!(event.key in targets)) return
    event.preventDefault()
    select(targets[event.key])
  }

  return (
    <div>
      <span className="mb-2 block text-center text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</span>
      <div
        ref={list}
        className="scrollable-touch scrollbar-hidden snap-y snap-mandatory overflow-y-auto rounded-2xl bg-surface-input px-2 ring-1 ring-inset ring-app-border focus-visible:outline-accent-blue"
        style={{ height: ROW_HEIGHT * 5, paddingBlock: ROW_HEIGHT * 2 }}
        role="listbox"
        aria-label={label}
        aria-activedescendant={`${id}-${selected}`}
        tabIndex={0}
        onScroll={() => setSelected(readValue())}
        onKeyDown={handleKeyDown}
      >
        {VALUES.map((item) => (
          <div
            key={item}
            id={`${id}-${item}`}
            style={{ height: ROW_HEIGHT }}
            className={cn(
              'grid cursor-pointer snap-center select-none place-items-center rounded-xl text-2xl font-semibold tabular-nums',
              item === selected ? 'bg-accent-blue text-white' : 'text-text-secondary active:bg-surface-elevated',
            )}
            role="option"
            aria-selected={item === selected}
            onClick={() => select(item)}
          >
            {String(item).padStart(2, '0')}
          </div>
        ))}
      </div>
    </div>
  )
}
