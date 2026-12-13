export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
export type Localized = Readonly<{ zh: string; en: string }>
export type Difficulty = 'D0' | 'D1' | 'D2' | 'D3' | 'D4' | 'D5' | 'D6' | 'D7'
export type Profile = readonly [
  depth: number, breadth: number, logic: number, information: number,
  algorithm: number, rules: number, operations: number, crossPuzzle: number,
]
export type HintLevel = 1 | 2 | 3 | 4 | 5 | 6

export interface PuzzleMeta {
  readonly id: string
  readonly type: string
  readonly title: Localized
  readonly difficulty: Difficulty
  readonly profile: Profile
  readonly required: boolean
  readonly knowledgeIds: readonly string[]
  readonly ruleArchiveIds: readonly string[]
  readonly solutionPolicy: 'unique' | 'multiple' | 'any'
}

export type Answer = { kind: 'text'; value: string } | { kind: 'state'; value: Json }
export type SolveStatus = 'UNSAT' | 'UNIQUE' | 'MULTIPLE' | 'SAT' | 'UNKNOWN' | 'TIMEOUT'

export interface SolveResult<A = Answer> {
  readonly status: SolveStatus
  readonly witnesses: readonly A[]
  readonly complete: boolean
  readonly explored: number
  readonly reason?: string
}

// The caller supplies a monotonic clock and a compatible cancellation signal.
export type Clock = () => number
export interface Budget {
  readonly maxNodes: number
  readonly deadlineMs: number
  readonly signal: { readonly aborted: boolean }
}

declare const seedBrand: unique symbol
export type Seed = number & { readonly [seedBrand]: true }

export interface Context {
  readonly seed: Seed
  readonly tick: number
  readonly rng: () => number
}

export interface Feedback {
  readonly code: string
  readonly feedbackKey: string
  readonly args?: Readonly<Record<string, Json>>
}

export interface ValidationResult extends Feedback {
  readonly ok: boolean
}
