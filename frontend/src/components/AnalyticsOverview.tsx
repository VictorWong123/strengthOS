import { useState, type ChangeEvent } from 'react'
import type { MuscleGroupVolume, PersonalRecord } from '../lib/analyticsSummary'
import { Select } from './ui'

type AnalyticsOverviewProps = {
  periodDays: number | null
  personalRecords: PersonalRecord[]
  muscleGroups: MuscleGroupVolume[]
  onPeriodChange: (days: number | null) => void
}

export function AnalyticsOverview({ periodDays, personalRecords, muscleGroups, onPeriodChange }: AnalyticsOverviewProps) {
  function handlePeriodChange(event: ChangeEvent<HTMLSelectElement>) {
    onPeriodChange(event.target.value === 'all' ? null : Number(event.target.value))
  }

  return (
    <section className="space-y-5 border-y border-app-border py-5" aria-labelledby="training-insights-heading">
      <div className="flex items-center justify-between gap-4">
        <h2 id="training-insights-heading" className="text-xl font-semibold tracking-tight">Training insights</h2>
        <Select value={periodDays ?? 'all'} onChange={handlePeriodChange} aria-label="Training insights period" className="min-h-11 w-auto py-2 text-sm">
          <option value={7}>1 week</option>
          <option value={30}>1 month</option>
          <option value={90}>3 months</option>
          <option value={180}>6 months</option>
          <option value={365}>1 year</option>
          <option value="all">All time</option>
        </Select>
      </div>
      <div className="grid gap-7 md:grid-cols-2">
        <PersonalRecords records={personalRecords} />
        <MuscleGroupBreakdown groups={muscleGroups} />
      </div>
    </section>
  )
}

function PersonalRecords({ records }: { records: PersonalRecord[] }) {
  const [showAll, setShowAll] = useState(false)
  const visibleRecords = showAll ? records : records.slice(0, 4)
  return (
    <section className="space-y-3">
      <h3 className="text-[17px] font-semibold">Personal records</h3>
      {records.length ? (
        <ul className="divide-y divide-app-border">
          {visibleRecords.map((record) => (
            <li key={record.exerciseId} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div>
                <p className="font-medium">{record.exerciseName}</p>
                <p className="text-sm text-text-secondary">{formatDate(record.date)}</p>
              </div>
              <p className="whitespace-nowrap font-semibold tabular-nums">{formatWeight(record.weight)}</p>
            </li>
          ))}
        </ul>
      ) : <EmptyCardText>No weighted sets in this period.</EmptyCardText>}
      {records.length > 4 ? <ShowAllButton expanded={showAll} onClick={() => setShowAll((value) => !value)} /> : null}
    </section>
  )
}

function MuscleGroupBreakdown({ groups }: { groups: MuscleGroupVolume[] }) {
  const [showAll, setShowAll] = useState(false)
  const visibleGroups = showAll ? groups : groups.slice(0, 6)
  return (
    <section className="space-y-3">
      <h3 className="text-[17px] font-semibold">Volume by muscle group</h3>
      {groups.length ? (
        <ul className="space-y-3">
          {visibleGroups.map((group) => (
            <li key={group.muscle}>
              <div className="mb-1 flex justify-between gap-3 text-sm"><span>{group.muscle}</span><span className="text-text-secondary">{group.percentage}% of volume</span></div>
              <div className="h-2 overflow-hidden rounded-sm bg-surface-elevated"><div className="h-full rounded-sm bg-accent-blue" style={{ width: `${group.percentage}%` }} /></div>
            </li>
          ))}
        </ul>
      ) : <EmptyCardText>Complete weighted sets to see your training balance.</EmptyCardText>}
      {groups.length > 6 ? <ShowAllButton expanded={showAll} onClick={() => setShowAll((value) => !value)} /> : null}
    </section>
  )
}

function EmptyCardText({ children }: { children: string }) {
  return <p className="text-sm text-text-secondary">{children}</p>
}

function ShowAllButton({ expanded, onClick }: { expanded: boolean; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="touch-target text-sm font-semibold text-accent-blue">{expanded ? 'Show less' : 'Show all'}</button>
}

function formatDate(date: Date) {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatWeight(weight: number) {
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(weight)} lb`
}
