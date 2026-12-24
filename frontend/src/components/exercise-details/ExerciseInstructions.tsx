// Instructions remain readable even when the exercise demonstration is unavailable.
export function ExerciseInstructions({ steps }: { steps: string[] }) {
  if (!steps.length) return null

  return (
    <section>
      <h3 className="font-semibold">Instructions</h3>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-text-secondary">
        {steps.map((step, index) => <li key={index}>{step}</li>)}
      </ol>
    </section>
  )
}
