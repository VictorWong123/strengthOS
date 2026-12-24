// Translate nullable profile rows to editable fields and validate them before saving.
import type { Gender } from './quests'

export type ProfileRow = {
  id: string
  display_name: string | null
  first_name: string | null
  last_name: string | null
  gender: Gender
  age: number | null
  body_weight_lbs: number | null
  height_inches: number | null
  training_goal: string | null
  training_experience: string | null
  limitations: string | null
}

export type ProfileDraft = {
  displayName: string
  firstName: string
  lastName: string
  gender: Gender
  age: string
  bodyWeight: string
  heightFeet: string
  heightInches: string
  trainingGoal: string
  trainingExperience: string
  limitations: string
}

export const EMPTY_PROFILE_DRAFT: ProfileDraft = {
  displayName: '',
  firstName: '',
  lastName: '',
  gender: null,
  age: '',
  bodyWeight: '',
  heightFeet: '',
  heightInches: '',
  trainingGoal: '',
  trainingExperience: '',
  limitations: '',
}

export function profileToDraft(profile: ProfileRow): ProfileDraft {
  const heightFeet = profile.height_inches === null ? '' : String(Math.floor(profile.height_inches / 12))
  const heightInches = profile.height_inches === null ? '' : formatNumber(profile.height_inches % 12)

  return {
    displayName: profile.display_name ?? '',
    firstName: profile.first_name ?? '',
    lastName: profile.last_name ?? '',
    gender: profile.gender,
    age: profile.age === null ? '' : String(profile.age),
    bodyWeight: profile.body_weight_lbs === null ? '' : formatNumber(profile.body_weight_lbs),
    heightFeet,
    heightInches,
    trainingGoal: profile.training_goal ?? '',
    trainingExperience: profile.training_experience ?? '',
    limitations: profile.limitations ?? '',
  }
}

export function draftToProfilePayload(draft: ProfileDraft):
  | {
      ok: true
      value: Omit<ProfileRow, 'id'>
    }
  | { ok: false; message: string } {
  const age = parseOptionalNumber(draft.age)
  if (age === 'invalid' || (age !== null && (!Number.isInteger(age) || age < 1 || age > 120))) {
    return { ok: false, message: 'Enter a valid age or leave it blank.' }
  }

  const bodyWeight = parseOptionalNumber(draft.bodyWeight)
  if (bodyWeight === 'invalid' || (bodyWeight !== null && bodyWeight <= 0)) {
    return { ok: false, message: 'Enter a valid weight or leave it blank.' }
  }

  const heightFeet = parseOptionalNumber(draft.heightFeet)
  const heightInches = parseOptionalNumber(draft.heightInches)
  if (heightFeet === 'invalid' || heightInches === 'invalid') {
    return { ok: false, message: 'Enter a valid height or leave it blank.' }
  }
  if ((heightFeet !== null && heightFeet < 0) || (heightInches !== null && (heightInches < 0 || heightInches >= 12))) {
    return { ok: false, message: 'Enter height as feet plus inches from 0 to 11.' }
  }

  const totalHeight = heightFeet === null && heightInches === null ? null : (heightFeet ?? 0) * 12 + (heightInches ?? 0)
  if (totalHeight !== null && totalHeight <= 0) {
    return { ok: false, message: 'Enter a valid height or leave it blank.' }
  }

  return {
    ok: true,
    value: {
      display_name: displayNameFromDraft(draft),
      first_name: nullIfBlank(draft.firstName),
      last_name: nullIfBlank(draft.lastName),
      gender: draft.gender,
      age,
      body_weight_lbs: bodyWeight,
      height_inches: totalHeight,
      training_goal: nullIfBlank(draft.trainingGoal),
      training_experience: nullIfBlank(draft.trainingExperience),
      limitations: nullIfBlank(draft.limitations),
    },
  }
}

function displayNameFromDraft(draft: ProfileDraft): string | null {
  const joined = [draft.firstName.trim(), draft.lastName.trim()].filter(Boolean).join(' ')
  return joined || nullIfBlank(draft.displayName)
}

function parseOptionalNumber(value: string): number | null | 'invalid' {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : 'invalid'
}

function nullIfBlank(value: string): string | null {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)))
}
