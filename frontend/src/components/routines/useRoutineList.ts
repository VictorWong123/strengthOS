import { useMemo, useState } from 'react'
import { applyRoutineOrder, insertAfter, mergeRoutineOrder } from '../../lib/routineOrder'
import { copyRoutine } from '../../lib/routineWrites'
import { supabase } from '../../lib/supabase'
import { summarizeExercises } from '../../lib/training'
import type { Routine } from '../../lib/types'
import type { ActionContext } from '../session/actionContext'

const REORDER_HINT_KEY = 'strengthos:routine-reorder-hint:dismissed'

export function useRoutineList(
  { data, navigate, reportError, setStatus }: ActionContext,
  clearRoutineDraft: (id: string) => void,
) {
  const { routines, routineOrder, routineExercisesByRoutineId, exerciseById, updateOrder } = data
  const [showReorderHint, setShowReorderHint] = useState(() => localStorage.getItem(REORDER_HINT_KEY) !== '1')
  const [routineGroupExpanded, setRoutineGroupExpanded] = useState(true)
  const [selectedRoutineId, setSelectedRoutineId] = useState<string | null>(null)
  const [routineToDelete, setRoutineToDelete] = useState<Routine | null>(null)
  const orderedRoutines = useMemo(
    () => applyRoutineOrder(routines, routineOrder),
    [routineOrder, routines],
  )
  const selectedRoutine = selectedRoutineId ? data.routineById.get(selectedRoutineId) : undefined

  function closeDialogs() {
    setRoutineToDelete(null)
    setSelectedRoutineId(null)
  }

  async function duplicateRoutine(routine: Routine) {
    const result = await copyRoutine(supabase, routine, routineExercisesByRoutineId.get(routine.id) ?? [])
    if (result.error) return reportError(result.error)

    setStatus(null)
    await data.refreshRoutines()
    updateOrder((current) => insertAfter(current, routine.id, result.id))
    setSelectedRoutineId(null)
  }

  async function deleteRoutine() {
    if (!routineToDelete) return
    const { id } = routineToDelete
    const { error } = await supabase.from('routines').delete().eq('id', id)
    if (error) return reportError(error)

    data.setRoutines((current) => current.filter((routine) => routine.id !== id))
    data.setRoutineExercises((current) => current.filter((item) => item.routine_id !== id))
    updateOrder((current) => current.filter((item) => item !== id))
    closeDialogs()
    clearRoutineDraft(id)
    setStatus(null)
  }

  function reorderRoutines(routineIds: string[]) {
    updateOrder(() => mergeRoutineOrder(routineIds, routines.map((routine) => routine.id)))
  }

  function dismissReorderHint() {
    localStorage.setItem(REORDER_HINT_KEY, '1')
    setShowReorderHint(false)
  }

  function openRoutineForEdit(routineId: string) {
    setSelectedRoutineId(null)
    navigate(`/routines/${routineId}/edit`)
  }

  function routineSummary(routineId: string) {
    const items = routineExercisesByRoutineId.get(routineId) ?? []
    if (!items.length) return 'No exercises yet.'
    return summarizeExercises(items.map((item) => exerciseById.get(item.exercise_id)?.name ?? 'Unknown exercise'))
  }

  return {
    closeDialogs,
    listProps: {
      routines: orderedRoutines,
      routineGroupExpanded,
      showReorderHint,
      routineSummary,
      onToggleRoutineGroup: () => setRoutineGroupExpanded((current) => !current),
      onDismissReorderHint: dismissReorderHint,
      onOpenRoutine: openRoutineForEdit,
      onOpenRoutineMenu: setSelectedRoutineId,
      onReorderRoutines: reorderRoutines,
    },
    dialogs: {
      selectedRoutine,
      routineToDelete,
      closeMenu: () => setSelectedRoutineId(null),
      openRoutineForEdit,
      duplicateRoutine,
      setRoutineToDelete,
      deleteRoutine,
    },
  }
}
