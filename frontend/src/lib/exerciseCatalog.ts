import type { SupabaseClient } from '@supabase/supabase-js'
import type { Exercise } from './types'

const COLUMNS =
  'id, external_id, source, user_id, name, normalized_name, primary_muscle, secondary_muscles, body_part, equipment, movement_category, instructions, image_url, animation_url, thumbnail_url, is_custom, is_active'
const PAGE_SIZE = 1000

// The catalog exceeds Supabase's default row limit. Use the actual response length
// as the next offset in case the server has a smaller limit.
export async function loadExerciseCatalog(client: SupabaseClient) {
  const rows: Exercise[] = []
  let total: number | null = null
  while (total === null || rows.length < total) {
    const { data, error, count } = await client.from('exercises')
      .select(COLUMNS, rows.length ? {} : { count: 'exact' })
      .eq('is_active', true)
      .order('name')
      .order('id')
      .range(rows.length, rows.length + PAGE_SIZE - 1)
    if (error) return { data: null, error }
    if (!data.length) break
    total ??= count
    rows.push(...data)
    if (total === null && data.length < PAGE_SIZE) break
  }
  return { data: linkSeedExercises(rows), error: null }
}

// Imported workouts can reference the original bundled lifts. Keep their IDs,
// instructions and history, and share only missing fields with the matching lift.
const seedPairs = new Map([
  ['seed-barbell-bench-press', '0025'],
  ['seed-dumbbell-bench-press', '0289'],
  ['seed-smith-machine-bench-press', '0748'],
  ['seed-lat-pulldown', '0198'],
  ['seed-romanian-deadlift', '0085'],
])

function linkSeedExercises(rows: Exercise[]) {
  const shared = rows.filter((row) => !row.is_custom && row.user_id === null)
  const catalog = new Map(shared.filter((row) => row.source === 'exercisedb').map((row) => [row.external_id, row]))
  for (const seed of shared) {
    if (seed.source !== 'seed') continue
    const id = seedPairs.get(seed.external_id)
    const match = id && catalog.get(id)
    if (!match) continue
    seed.image_url ??= match.image_url
    seed.thumbnail_url ??= match.thumbnail_url
    match.primary_muscle ??= seed.primary_muscle
    match.body_part ??= seed.body_part
    match.equipment ??= seed.equipment
  }
  return rows
}
