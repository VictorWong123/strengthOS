// Account identity fields share the draft saved with the training details.
import type { ProfileDraft } from '../../lib/profile'
import { Field, Input, SectionHeader } from '../ui'

type AccountSectionProps = {
  email: string
  draft: ProfileDraft
  isLoading: boolean
  onChange: (patch: Partial<ProfileDraft>) => void
}

export function AccountSection({ email, draft, isLoading, onChange }: AccountSectionProps) {
  return (
    <section className="space-y-4 pb-2">
      <SectionHeader subtitle={email}>Account</SectionHeader>
      <div className="grid grid-cols-2 gap-3">
        <Field label="First name">
          <Input
            value={draft.firstName}
            disabled={isLoading}
            onChange={(event) => onChange({ firstName: event.target.value })}
          />
        </Field>
        <Field label="Last name">
          <Input
            value={draft.lastName}
            disabled={isLoading}
            onChange={(event) => onChange({ lastName: event.target.value })}
          />
        </Field>
      </div>
    </section>
  )
}
