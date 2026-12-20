const HEATMAP_DAYS = 52 * 7

function localDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

export function buildWorkoutHeatmap(dates: string[], today = new Date()) {
  const counts = new Map<number, number>()
  for (const timestamp of dates) {
    const day = localDay(new Date(timestamp))
    counts.set(day, (counts.get(day) ?? 0) + 1)
  }

  const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' })
  const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' })
  const months: { label: string; startRow: number; days: { key: number; label: string; count: number }[] }[] = []
  let workouts = 0
  for (let offset = HEATMAP_DAYS - 1; offset >= 0; offset--) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset)
    if (!months.length || date.getDate() === 1) {
      months.push({ label: monthFormat.format(date), startRow: date.getDay() + 1, days: [] })
    }
    const key = date.getTime()
    const count = counts.get(key) ?? 0
    workouts += count
    months[months.length - 1].days.push({ key, label: dayFormat.format(date), count })
  }
  return { months, workouts }
}
