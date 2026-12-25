import { formatNumber } from '../../lib/formatters'
import { buildWorkoutSummary, type WorkoutSummaryInput } from '../../lib/workoutRecords'
import { BottomSheet, DeleteTextButton, MetricCard, PrimaryButton } from '../ui'

const recordTitles = { 'Max Weight': 'Max weight PR', Volume: 'Volume PR' }

type Props = WorkoutSummaryInput & {
  open: boolean
  isClosing: boolean
  onClose: () => void
  onSave: () => void
  onDiscard: () => void
}

export function FinishWorkoutSheet({ open, isClosing, onClose, onSave, onDiscard, ...input }: Props) {
  if (!open) return null
  const summary = buildWorkoutSummary(input)

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Finish workout"
      footer={
        <div className="flex items-center gap-4">
          <DeleteTextButton label="Discard" aria-label="Discard workout" disabled={isClosing} onClick={onDiscard} />
          <PrimaryButton className="flex-1" disabled={isClosing} onClick={onSave}>Save workout</PrimaryButton>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-[1.4fr_0.8fr_1fr] gap-2 sm:grid-cols-3 sm:gap-3">
          <MetricCard label="Lifted" value={`${formatNumber(summary.totalVolume)} lb`} valueClassName="text-lg" />
          <MetricCard label="Sets" value={String(summary.completedSets)} valueClassName="text-lg" />
          <MetricCard label="Time" value={formatDuration(summary.durationSeconds)} valueClassName="text-lg" />
        </div>

        <div>
          <h3 className="item-title">Records</h3>
          {summary.prs.length ? (
            <div className="mt-3 space-y-2">
              {summary.prs.map((pr) => (
                <div key={`${pr.workoutExerciseId}-${pr.kind}`} className="rounded-button border border-accent-done/20 bg-surface-success px-3 py-3">
                  <div className="text-sm font-semibold text-accent-done">{recordTitles[pr.kind]}</div>
                  <div className="mt-1 text-sm">{pr.exerciseName}</div>
                  <div className="mt-1 text-xs text-text-secondary">
                    {formatNumber(pr.value)} {pr.unit}
                    {pr.previous > 0 ? ` beat ${formatNumber(pr.previous)} ${pr.unit}` : ' first recorded PR'}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 rounded-button bg-surface-input px-3 py-3 text-sm text-text-secondary">No new PRs this session.</p>
          )}
        </div>
      </div>
    </BottomSheet>
  )
}

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}
