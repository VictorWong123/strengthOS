import type { SupabaseClient } from '@supabase/supabase-js'
import { loadPages } from './supabasePages'
import type { Exercise } from './types'

const COLUMNS =
  'id, external_id, source, user_id, name, normalized_name, primary_muscle, secondary_muscles, body_part, equipment, movement_category, instructions, image_url, animation_url, thumbnail_url, is_custom, is_active'

export async function loadExerciseCatalog(client: SupabaseClient) {
  const { data, error } = await loadPages((from, to, options) =>
    client.from('exercises').select(COLUMNS, options)
      .eq('is_active', true)
      .order('name').order('id')
      .range(from, to),
  )
  if (error) return { data: null, error }
  return { data: linkSeedExercises(data), error: null }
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
