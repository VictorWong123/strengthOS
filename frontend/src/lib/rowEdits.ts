// Serialize saves for each row independently. Unconfirmed patches stay visible
// while the last confirmed values provide a safe rollback for each field.
type Row = { id: string }
type Pending<T> = {
  confirmed: T
  patches: Partial<T>[]
  tail: Promise<void>
}

export function createRowEdits<T extends Row>(
  setRows: (update: (current: T[]) => T[]) => void,
  write: (id: string, patch: Partial<T>) => PromiseLike<unknown>,
) {
  const pending = new Map<string, Pending<T>>()

  function apply(id: string, patch: Partial<T>) {
    setRows((rows) => rows.map((item) => item.id === id ? { ...item, ...patch } : item))
  }

  function save(row: T, patch: Partial<T>) {
    const queue: Pending<T> = pending.get(row.id) ?? { confirmed: row, patches: [], tail: Promise.resolve() }
    pending.set(row.id, queue)
    queue.patches.push(patch)
    apply(row.id, patch)

    const result = queue.tail.then(async () => {
      try {
        await write(row.id, patch)
        queue.confirmed = { ...queue.confirmed, ...patch }
      } catch (error) {
        const restore: Partial<T> = {}
        for (const key of Object.keys(patch) as (keyof T)[]) {
          // A later edit to this field already owns its displayed value.
          if (!queue.patches.slice(1).some((next) => key in next)) restore[key] = queue.confirmed[key]
        }
        apply(row.id, restore)
        throw error
      } finally {
        queue.patches.shift()
        if (!queue.patches.length) pending.delete(row.id)
      }
    })
    // Report this write's error to its caller without cancelling later edits.
    queue.tail = result.catch(() => {})
    return result
  }

  async function confirmedRow(row: T) {
    const queue = pending.get(row.id)
    if (!queue) return row
    await queue.tail
    return queue.confirmed
  }

  return { save, confirmedRow }
}
