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
          className="flex min-w-0 flex-1 overflow-x-auto pb-1"
          onScroll={({ currentTarget }) => {
            setAtStart(currentTarget.scrollLeft <= 1)
            setAtEnd(currentTarget.scrollLeft + currentTarget.clientWidth >= currentTarget.scrollWidth - 1)
          }}
        >
          {months.map((month) => (
            <div key={month.label} className="w-1/2 shrink-0 px-1 min-[512px]:w-1/3 sm:w-1/4 md:w-1/5">
              <h3 className="sticky left-0 h-6 w-fit whitespace-nowrap pl-1 font-medium">{month.label}</h3>
              <div className="grid grid-flow-col auto-cols-fr grid-cols-5 grid-rows-7">
                {month.days.map((day, index) => {
                  const description = describeDay(day)
                  return (
                    <label
                      key={day.key}
                      style={index === 0 ? { gridRowStart: month.startRow } : undefined}
                      className="relative grid h-6 cursor-pointer place-items-center"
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
                        'h-3.5 w-3.5 rounded-[5px] peer-checked:ring-1 peer-checked:ring-accent-blue peer-checked:ring-offset-1 peer-checked:ring-offset-surface-card peer-focus-visible:ring-2 min-[375px]:h-4 min-[375px]:w-4',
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
  if (count <= 0) return 'bg-surface-blue'
  if (count === 1) return 'bg-accent-blue/75'
  if (count === 2) return 'bg-accent-blue'
  if (count === 3) return 'bg-accent-pressed'
  return 'bg-blue-950'
}
