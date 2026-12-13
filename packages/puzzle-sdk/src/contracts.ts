import type { Context, Feedback, Json, PuzzleMeta, Seed, ValidationResult } from '@decode/core'

export type ReadonlyJson =
  | null | boolean | number | string
  | readonly ReadonlyJson[]
  | { readonly [key: string]: ReadonlyJson }

export type DeepReadonly<T, Depth extends readonly unknown[] = []> =
  Depth['length'] extends 6 ? ReadonlyJson
    : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K], [...Depth, 0]> } : T

export type ReadonlyAnswer =
  | Readonly<{ kind: 'text'; value: string }>
  | Readonly<{ kind: 'state'; value: ReadonlyJson }>
export type Cost = Readonly<Record<string, number>>

export interface PuzzleModule<S extends Json, A extends Json, P extends Json> {
  readonly meta: PuzzleMeta
  parseParams(raw: Json): P
  initialize(params: DeepReadonly<P>, context: Context): S
  parseState(raw: Json): S
  parseAction(raw: Json): A
  reduce(state: DeepReadonly<S>, action: DeepReadonly<A>, context: Context): {
    readonly state: S
    readonly cost: Cost
  }
  validate(initial: DeepReadonly<S>, state: DeepReadonly<S>, answer: ReadonlyAnswer): ValidationResult
}

export interface InstanceOptions {
  readonly instanceId: string
  readonly seed: unknown
  readonly params: unknown
}

export interface PuzzleSnapshot {
  readonly instanceId: string
  readonly puzzleId: string
  readonly seed: Seed
  readonly initialState: ReadonlyJson
  readonly state: ReadonlyJson
  readonly tick: number
  readonly attempts: number
  readonly status: 'READY' | 'ACTIVE' | 'SOLVED'
}

export type DispatchResult =
  | { readonly ok: true; readonly snapshot: PuzzleSnapshot; readonly cost: Cost }
  | { readonly ok: false; readonly snapshot: PuzzleSnapshot; readonly feedback: Feedback }

export interface SubmitResult {
  readonly validation: ValidationResult
  readonly snapshot: PuzzleSnapshot
}

export interface PuzzleSession {
  getSnapshot(): PuzzleSnapshot
  dispatchAction(raw: unknown): DispatchResult
  submitAnswer(raw: unknown): SubmitResult
}

export interface PuzzleRegistry {
  register<S extends Json, A extends Json, P extends Json>(module: PuzzleModule<S, A, P>): void
  get(id: string): PuzzleMeta
  list(): readonly PuzzleMeta[]
  createInstance(id: string, options: InstanceOptions): PuzzleSession
}
