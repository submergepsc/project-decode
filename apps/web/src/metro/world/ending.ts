type Ending = 'baseline' | 'corroborated' | 'complete'

// The shell opens the R02 ending after all three mainline stations clear.
export function optionalTrace(solved: number, assisted: number): { count: number; ending: Ending } {
  const count = Math.max(0, Math.min(7, solved + assisted - 3))
  return { count, ending: count === 7 ? 'complete' : count > 0 ? 'corroborated' : 'baseline' }
}
