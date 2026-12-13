type Ending = 'baseline' | 'corroborated' | 'complete'

// P35 opens this summary only with all three mainline instruments verified.
export function optionalTrace(solved: number, assisted: number): { count: number; ending: Ending } {
  const count = Math.max(0, Math.min(7, solved + assisted - 3))
  return { count, ending: count === 7 ? 'complete' : count > 0 ? 'corroborated' : 'baseline' }
}
