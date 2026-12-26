export type WorkoutSetNumberField = 'weight' | 'reps'

type ParsedWorkoutSetNumber =
  | { value: number | null; error: null }
  | { value: null; error: string }

const MAX_WEIGHT = 999_999.99
const MAX_REPS = 2_147_483_647

export function parseWorkoutSetNumber(input: string, field: WorkoutSetNumberField): ParsedWorkoutSetNumber {
  const trimmed = input.trim()
  if (!trimmed) return { value: null, error: null }

  if (field === 'weight') {
    const value = Number(trimmed)
    if (!/^(?:\d+|\d*\.\d{1,2})$/.test(trimmed) || value > MAX_WEIGHT) {
      return { value: null, error: 'Weight must be 0–999,999.99 with up to 2 decimal places.' }
    }
    return { value, error: null }
  }

  const value = Number(trimmed)
  if (!/^\d+$/.test(trimmed) || value > MAX_REPS) {
    return { value: null, error: 'Reps must be a whole number from 0–2,147,483,647.' }
  }
  return { value, error: null }
}
