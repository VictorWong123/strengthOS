// Optional measurements and preferences, followed by the shared profile save action.
import type { ProfileDraft } from '../../lib/profile'
import type { Gender } from '../../lib/quests'
import { Field, Input, PrimaryButton, Select, Textarea } from '../ui'

type TrainingDetailsProps = {
  draft: ProfileDraft
  isLoading: boolean
  isSaving: boolean
  onChange: (patch: Partial<ProfileDraft>) => void
  onSave: () => void
}

export function TrainingDetails({ draft, isLoading, isSaving, onChange, onSave }: TrainingDetailsProps) {
  return (
    <section className="space-y-4 border-t border-app-border pt-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-xl font-semibold tracking-tight">Training details</h2>
        <span className="text-sm text-text-secondary">Optional</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Age">
          <Input
            inputMode="numeric"
            value={draft.age}
            disabled={isLoading}
            onChange={(event) => onChange({ age: event.target.value })}
          />
        </Field>
        <Field label="Weight (lb)">
          <Input
            inputMode="decimal"
            value={draft.bodyWeight}
            disabled={isLoading}
            onChange={(event) => onChange({ bodyWeight: event.target.value })}
          />
        </Field>
        <fieldset className="col-span-2 min-w-0">
          <legend className="mb-2 text-sm font-medium text-text-secondary">Height (ft / in)</legend>
          <div className="grid grid-cols-2 gap-3">
            <Input
              inputMode="numeric"
              aria-label="Height in feet"
              placeholder="ft"
              value={draft.heightFeet}
              disabled={isLoading}
              onChange={(event) => onChange({ heightFeet: event.target.value })}
            />
            <Input
              inputMode="decimal"
              aria-label="Additional inches"
              placeholder="in"
              value={draft.heightInches}
              disabled={isLoading}
              onChange={(event) => onChange({ heightInches: event.target.value })}
            />
          </div>
        </fieldset>
      </div>
      <div className="grid gap-3">
        <Field label="Goal">
          <Select
            value={draft.trainingGoal}
            disabled={isLoading}
            onChange={(event) => onChange({ trainingGoal: event.target.value })}
          >
            <option value="">Select</option>
            <option value="strength">Strength</option>
            <option value="muscle">Muscle gain</option>
            <option value="fat_loss">Fat loss</option>
            <option value="general_fitness">General fitness</option>
            <option value="performance">Performance</option>
          </Select>
        </Field>
        <Field label="Avatar gender">
          <Select
            value={draft.gender ?? ''}
            disabled={isLoading}
            onChange={(event) => {
              const gender = (event.target.value || null) as Gender
              onChange({ gender })
            }}
          >
            <option value="">Unspecified</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
          </Select>
        </Field>
        <Field label="Experience">
          <Select
            value={draft.trainingExperience}
            disabled={isLoading}
            onChange={(event) => onChange({ trainingExperience: event.target.value })}
          >
            <option value="">Select</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </Select>
        </Field>
        <Field label="Limitations">
          <Textarea
            className="min-h-[84px]"
            placeholder="Injuries, equipment limits, schedule, preferences"
            value={draft.limitations}
            disabled={isLoading}
            onChange={(event) => onChange({ limitations: event.target.value })}
          />
        </Field>
      </div>
      <PrimaryButton className="w-full" disabled={isLoading || isSaving} onClick={onSave}>
        {isSaving ? 'Saving…' : 'Save profile'}
      </PrimaryButton>
    </section>
  )
}
