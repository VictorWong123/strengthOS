import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { buildWorkoutHeatmap } from '../../lib/workoutHeatmap'
import { IconButton, SurfaceCard, cn } from '../ui'

export function WorkoutHeatmap({ dates }: { dates: string[] }) {
  const { months, workouts } = useMemo(() => buildWorkoutHeatmap(dates), [dates])
  const [selectedDay, setSelectedDay] = useState<number>()
  const days = months.flatMap((month) => month.days).reverse()
  const selected = days.find((day) => day.key === selectedDay)
    ?? days.find((day) => day.count > 0) ?? days[0]
  const group = useId()
  const scroller = useRef<HTMLDivElement>(null)

  const [atStart, setAtStart] = useState(false)
  const [atEnd, setAtEnd] = useState(true)

  function page(direction: number) {
    const container = scroller.current
    if (container) container.scrollBy({ left: direction * container.clientWidth * 0.85, behavior: 'smooth' })
  }

  useLayoutEffect(() => {
    const container = scroller.current
    if (container) container.scrollLeft = container.scrollWidth
  }, [])

  return (
    <SurfaceCard className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Workout Heatmap</h2>
          <p className="mt-1 text-sm text-text-secondary">
            {workouts} workout{workouts === 1 ? '' : 's'} done
          </p>
        </div>
        <div className="hidden gap-1 sm:flex">
          <IconButton aria-label="Earlier months" disabled={atStart} onClick={() => page(-1)}>
            <ChevronLeft size={18} />
          </IconButton>
          <IconButton aria-label="Later months" disabled={atEnd} onClick={() => page(1)}>
            <ChevronRight size={18} />
          </IconButton>
        </div>
      </div>
      <div className="flex gap-2 text-xs">
        <div className="pt-6 text-text-secondary" aria-hidden="true">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
            <div key={day} className="h-6 leading-6">{day}</div>
          ))}
        </div>
        <div
          ref={scroller}
          role="radiogroup"
          aria-label="Workout date"
          className="flex gap-4 overflow-x-auto pb-1"
          onScroll={({ currentTarget }) => {
            setAtStart(currentTarget.scrollLeft <= 1)
            setAtEnd(currentTarget.scrollLeft + currentTarget.clientWidth >= currentTarget.scrollWidth - 1)
          }}
        >
          {months.map((month) => (
            <div key={month.label} className="shrink-0">
              <h3 className="sticky left-0 h-6 w-fit whitespace-nowrap font-medium">{month.label}</h3>
              <div className="grid grid-flow-col auto-cols-[24px] grid-rows-7">
                {month.days.map((day, index) => {
                  const description = describeDay(day)
                  return (
                    <label
                      key={day.key}
                      style={index === 0 ? { gridRowStart: month.startRow } : undefined}
                      className="relative grid h-6 w-6 cursor-pointer place-items-center"
                      title={description}
                      onPointerEnter={(event) => {
                        if (event.pointerType === 'mouse') setSelectedDay(day.key)
                      }}
                    >
                      <input
                        type="radio"
                        name={group}
                        aria-label={description}
                        checked={selected.key === day.key}
                        onChange={() => setSelectedDay(day.key)}
                        className="peer sr-only"
                      />
                      <span className={cn(
                        'h-4 w-4 rounded-[4px] peer-checked:ring-1 peer-checked:ring-white peer-checked:ring-offset-2 peer-checked:ring-offset-surface-card peer-focus-visible:ring-2',
                        heatmapColor(day.count),
                      )} />
                    </label>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <p aria-live="polite" className="text-sm">{describeDay(selected)}</p>
    </SurfaceCard>
  )
}

function describeDay({ label, count }: { label: string; count: number }) {
  return `${label} · ${count} workout${count === 1 ? '' : 's'}`
}

function heatmapColor(count: number) {
  if (count <= 0) return 'bg-white/10'
  if (count === 1) return 'bg-emerald-600'
  if (count === 2) return 'bg-emerald-500'
  if (count === 3) return 'bg-emerald-400'
  return 'bg-emerald-200'
}
