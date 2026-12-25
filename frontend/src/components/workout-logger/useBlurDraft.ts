// Display the latest saved or optimistic value until the user starts typing.
// A delayed response must never reset an in-progress edit.
import { useState, type ChangeEvent } from 'react'

export function useBlurDraft(value: string, commit: (next: string) => void) {
  const [draft, setDraft] = useState<string | null>(null)
  return {
    value: draft ?? value,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(event.target.value),
    onBlur: () => {
      setDraft(null)
      if (draft !== null && draft !== value) commit(draft)
    },
  }
}
