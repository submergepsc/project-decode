type Trace = 'baseline' | 'corroborated' | 'complete'

export function traceFromCount(count: number): Trace {
  return count >= 4 ? 'complete' : count > 0 ? 'corroborated' : 'baseline'
}

// The campaign only shows Finale after P36. P37–P40 are always optional.
export function endingTrace(solved: number, assisted: number): { count: number; trace: Trace } {
  const count = Math.max(0, Math.min(4, solved + assisted - 1))
  return { count, trace: traceFromCount(count) }
}
