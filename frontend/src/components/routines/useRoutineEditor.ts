import { useMemo, useState } from 'react'
import type { Route } from '../../lib/routes'
import {
  appendExercise, buildRoutineDraft, moveExercise, removeExercise,
  type RoutineDraft, type RoutineExercisePatch,
} from '../../lib/routineDraft'
import { saveRoutineDraft } from '../../lib/routineWrites'
import { supabase } from '../../lib/supabase'
import type { Exercise } from '../../lib/types'
import type { ActionContext } from '../session/actionContext'

export function useRoutineEditor({ data, userId, setStatus, reportError, navigate }: ActionContext, route: Route) {
  const { exerciseById, routineById, routineExercisesByRoutineId, isInitialLoading, loadError } = data
  // Keep unsaved edits in this signed-in session, independently for each editor.
  const [routineDrafts, setRoutineDrafts] = useState(() => new Map<string, RoutineDraft>())
  const [isSavingRoutine, setIsSavingRoutine] = useState(false)

  const routineDraft = useMemo(() => {
    if (route.name === 'routine-new') {
      return routineDrafts.get('new') ?? buildRoutineDraft({ exerciseById })
    }
    if (route.name !== 'routine-edit' || isInitialLoading || loadError) return null
    const routine = routineById.get(route.routineId)
    if (!routine) return null
    return routineDrafts.get(routine.id) ?? buildRoutineDraft({
      routine,
      routineExercises: routineExercisesByRoutineId.get(routine.id),
      exerciseById,
    })
  }, [exerciseById, isInitialLoading, loadError, route, routineById, routineDrafts, routineExercisesByRoutineId])

  function updateRoutineDraft(update: (draft: RoutineDraft) => RoutineDraft) {
    if (!routineDraft) return
    const { sourceKey } = routineDraft
    setRoutineDrafts((current) => new Map(current).set(sourceKey, update(current.get(sourceKey) ?? routineDraft)))
  }

  function clearRoutineDraft(sourceKey: string) {
    setRoutineDrafts((current) => {
      const next = new Map(current)
      next.delete(sourceKey)
      return next
    })
  }

  function addExercise(exercise: Exercise) {
    const id = `draft-${exercise.id}-${crypto.randomUUID()}`
    const createdAt = new Date().toISOString()
    updateRoutineDraft((current) => appendExercise(current, exercise, id, createdAt))
    setStatus(null)
  }

  async function saveRoutine() {
    if (!routineDraft?.name.trim() || !routineDraft.exercises.length) return

    setIsSavingRoutine(true)
    try {
      const previous = routineDraft.routineId ? routineExercisesByRoutineId.get(routineDraft.routineId) : undefined
      const result = await saveRoutineDraft(supabase, userId, routineDraft, previous ?? [])
      if (result.error) return reportError(result.error)

      await data.loadData(false)
      if (!routineDraft.routineId) {
        const id = result.id
        data.updateOrder((current) => [id, ...current.filter((item) => item !== id)])
      }
      setStatus(null)
      clearRoutineDraft(routineDraft.sourceKey)
      // A user may have switched tabs while the request was in flight.
      if (window.location.pathname === route.pathname) navigate('/workout')
    } finally {
      setIsSavingRoutine(false)
    }
  }

  function discardRoutineDraft() {
    if (routineDraft) clearRoutineDraft(routineDraft.sourceKey)
    navigate('/workout')
  }

  function updateRoutineExerciseField(id: string, patch: RoutineExercisePatch) {
    updateRoutineDraft((draft) => ({
      ...draft,
      exercises: draft.exercises.map((item) => item.id === id ? { ...item, ...patch } : item),
    }))
  }

  return {
    addExercise,
    clearRoutineDraft,
    editorProps: {
      draft: routineDraft,
      isSaving: isSavingRoutine,
      onBack: discardRoutineDraft,
      onCancel: discardRoutineDraft,
      onSave: saveRoutine,
      onNameChange: (name: string) => updateRoutineDraft((draft) => ({ ...draft, name })),
      onNotesChange: (notes: string) => updateRoutineDraft((draft) => ({ ...draft, notes })),
      onRemoveExercise: (id: string) => updateRoutineDraft((draft) => removeExercise(draft, id)),
      onMoveExercise: (id: string, direction: -1 | 1) => updateRoutineDraft((draft) => moveExercise(draft, id, direction)),
      onExerciseFieldChange: updateRoutineExerciseField,
    },
  }
}
