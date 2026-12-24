// Keep source arrays untouched. Ordering a group only once matters for long histories.
export function groupBy<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  compare?: (left: T, right: T) => number,
) {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  if (compare) {
    for (const group of groups.values()) group.sort(compare)
  }
  return groups
}
