// Drag horizontally to inspect an outfit. Taps and arrow keys turn it in steps.
import { useEffect, useRef, useState } from 'react'
import { MoveHorizontal, Sparkle, UserRound } from 'lucide-react'
import { clothes, type Gender, type Outfit } from '../../lib/quests'
import type { createAvatarScene } from './avatar/scene'

type Scene = ReturnType<typeof createAvatarScene>

export function Avatar({ gender, outfit }: { gender: Gender; outfit: Outfit }) {
  const { top, bottom } = outfit
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef({ x: 0, moved: false })
  const [scene, setScene] = useState<Scene | null>(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    let viewer: Scene | undefined
    let cancelled = false
    import('./avatar/scene').then(({ createAvatarScene }) => {
      if (cancelled || !canvas.current) return
      viewer = createAvatarScene(canvas.current)
      setScene(viewer)
    }).catch(() => {
      if (!cancelled) setUnavailable(true)
    })
    return () => {
      cancelled = true
      viewer?.dispose()
    }
  }, [])

  useEffect(() => {
    scene?.update(gender, { top, bottom })
  }, [scene, gender, top, bottom])

  const description = `${gender ? gender + ' ' : ''}avatar in ${clothes[top]} and ${clothes[bottom]}`
  return (
    <button
      type="button"
      className="relative isolate mx-auto block h-[clamp(192px,min(40svh,100svh_-_376px),380px)] w-full max-w-[480px] cursor-grab touch-pan-y select-none outline-none focus-visible:ring-2 focus-visible:ring-accent-blue active:cursor-grabbing disabled:cursor-auto"
      disabled={!scene}
      aria-label={scene ? `Rotate ${description}. Drag, tap, or use the arrow keys.` : description}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { x: event.clientX, moved: false }
      }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
        const dx = event.clientX - drag.current.x
        if (!drag.current.moved && Math.abs(dx) < 4) return
        drag.current = { x: event.clientX, moved: true }
        scene?.rotate(Math.PI * dx / Math.min(136, event.currentTarget.clientWidth))
      }}
      onClick={(event) => {
        if (event.detail === 0 || !drag.current.moved) scene?.rotate(Math.PI / 2, true)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        scene?.rotate((event.key === 'ArrowLeft' ? -1 : 1) * Math.PI / 4, true)
      }}
    >
      <span className="absolute inset-0 bg-[radial-gradient(ellipse_closest-side,#d5e3ff_0%,#e7eeff_60%,transparent_100%)]" />
      <Sparkle aria-hidden="true" size={17} className="absolute left-[23%] top-[27%] fill-blue-200 text-blue-200" />
      <Sparkle aria-hidden="true" size={12} className="absolute right-[22%] top-[49%] fill-blue-300 text-blue-300" />
      <Sparkle aria-hidden="true" size={10} className="absolute right-[31%] top-[13%] fill-blue-200 text-blue-200" />
      <span className="absolute bottom-[9%] left-1/2 h-[9%] w-[58%] max-w-56 -translate-x-1/2 rounded-[50%] border border-blue-200/90 bg-blue-100/60" />
      <span className="absolute bottom-[11%] left-1/2 h-[5%] w-[38%] max-w-36 -translate-x-1/2 rounded-[50%] bg-blue-900/20 blur-[4px]" />
      {unavailable ? (
        <span className="relative flex flex-col items-center gap-2 text-xs font-semibold text-text-secondary">
          <UserRound size={40} />{clothes[top]}<br />{clothes[bottom]}
        </span>
      ) : (
        <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[91%] w-full" />
      )}
      {scene ? (
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0.5 flex items-center justify-center gap-1 text-xs font-medium text-text-secondary">
          <MoveHorizontal size={17} /> Drag to spin
        </span>
      ) : null}
    </button>
  )
}
