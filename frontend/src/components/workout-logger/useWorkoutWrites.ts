// Keep workout writes alive across tab switches. Finish and discard must wait
// for pending edits and must never race one another.
import { useRef, useState } from 'react'
import type { ActionContext } from '../session/actionContext'

type Write = () => Promise<void>

export function useWorkoutWrites(reportError: ActionContext['reportError']) {
  const pending = useRef(new Set<Promise<boolean>>())
  const closing = useRef(false)
  const [isClosing, setIsClosing] = useState(false)
  const [writeFailure, setWriteFailure] = useState(0)

  async function attempt(write: Write) {
    try {
      await write()
      return true
    } catch (error) {
      setWriteFailure((count) => count + 1)
      reportError({ message: error instanceof Error ? error.message : 'Could not save workout changes. Please try again.' })
      return false
    }
  }

  async function run(write: Write) {
    if (closing.current) return false
    const task = attempt(write)
    pending.current.add(task)
    const success = await task
    pending.current.delete(task)
    return success
  }

  async function close(write: Write) {
    if (closing.current) return
    closing.current = true
    setIsClosing(true)
    try {
      const results = await Promise.all(pending.current)
      if (results.every(Boolean)) await attempt(write)
    } finally {
      closing.current = false
      setIsClosing(false)
    }
  }

  return { run, close, isClosing, writeFailure }
}
