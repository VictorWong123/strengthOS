import type { PostgrestResponse } from '@supabase/supabase-js'

// Use the returned row count for the next offset, even when the server caps a page.
export async function loadPages<T>(
  page: (from: number, to: number, options: { count?: 'exact' }) => PromiseLike<PostgrestResponse<T>>,
) {
  const rows: T[] = []
  const size = 1000
  let total: number | null = null
  while (total === null || rows.length < total) {
    const { data, count, error } = await page(rows.length, rows.length + size - 1, rows.length ? {} : { count: 'exact' })
    if (error) return { data: null, error }
    if (!data.length) break
    total ??= count
    rows.push(...data)
    if (total === null && data.length < size) break
  }
  return { data: rows, error: null }
}
