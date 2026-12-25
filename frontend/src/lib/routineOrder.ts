import type { Routine } from './types'

export function applyRoutineOrder(routines: Routine[], routineOrder: string[]) {
  const orderMap = new Map(routineOrder.map((id, index) => [id, index]))
  return [...routines].sort((left, right) => {
    const leftIndex = orderMap.get(left.id)
    const rightIndex = orderMap.get(right.id)
    if (leftIndex === undefined && rightIndex === undefined) {
      return new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
    }
    if (leftIndex === undefined) return 1
    if (rightIndex === undefined) return -1
    return leftIndex - rightIndex
  })
}

export function loadRoutineOrder(userId: string) {
  try {
    const raw = localStorage.getItem(routineOrderKey(userId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

export function persistRoutineOrder(userId: string, routineIds: string[]) {
  localStorage.setItem(routineOrderKey(userId), JSON.stringify(routineIds))
}

function routineOrderKey(userId: string) {
  return `strengthos:routine-order:${userId}`
}

export function mergeRoutineOrder(current: string[], routineIds: string[]) {
  const available = new Set(routineIds)
  const retained = current.filter((id) => available.has(id))
  const known = new Set(retained)
  return [...retained, ...routineIds.filter((id) => !known.has(id))]
}

export function insertAfter(current: string[], existingId: string, nextId: string) {
  const normalized = current.filter((id) => id !== nextId)
  const index = normalized.indexOf(existingId)
  if (index < 0) return [nextId, ...normalized]
  normalized.splice(index + 1, 0, nextId)
  return normalized
}
