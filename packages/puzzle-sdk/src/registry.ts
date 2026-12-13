import { DecodeError, parseSeed, xorshift32 } from '@decode/core'
import type { Context, Json, Profile, PuzzleMeta, Seed, ValidationResult } from '@decode/core'
import { error, errorFeedback, isRecord, jsonSnapshot, snapshotOutput } from './data.js'
import type {
  Cost, DeepReadonly, InstanceOptions, PuzzleModule, PuzzleRegistry, PuzzleSession, PuzzleSnapshot, ReadonlyAnswer, ReadonlyJson,
} from './contracts.js'

const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,63}$/
const isId = (value: unknown): value is string => typeof value === 'string' && idPattern.test(value)
const moduleDataError = () => error('INVALID_MODULE_DATA', 'invalidModuleData')
const answerError = () => error('INVALID_ANSWER', 'invalidAnswer')
const closedError = () => error('ALREADY_SOLVED', 'alreadySolved')

interface Registered {
  readonly meta: PuzzleMeta
  create(options: InstanceOptions): PuzzleSession
}

export function createPuzzleRegistry(): PuzzleRegistry {
  const entries = new Map<string, Registered>()
  const fetch = (id: string): Registered => {
    const item = entries.get(id)
    if (!item) throw error('UNKNOWN_PUZZLE', 'unknownPuzzle', { id })
    return item
  }
  return Object.freeze({
    register<S extends Json, A extends Json, P extends Json>(module: PuzzleModule<S, A, P>) {
      const meta = readMeta(module.meta)
      if (entries.has(meta.id)) throw error('DUPLICATE_PUZZLE', 'duplicatePuzzle', { id: meta.id })
      entries.set(meta.id, { meta, create: options => createSession(module, meta.id, options) })
    },
    get: (id: string) => fetch(id).meta,
    list: () => Object.freeze(Array.from(entries.values(), item => item.meta)),
    createInstance: (id: string, options: InstanceOptions) => fetch(id).create(options),
  })
}

function readMeta(meta: PuzzleMeta): PuzzleMeta {
  const invalid = () => error('INVALID_METADATA', 'invalidMetadata')
  const data = jsonSnapshot(meta, invalid)
  if (!isRecord(data)) throw invalid()
  const { id, type, title, difficulty, profile, required, knowledgeIds, ruleArchiveIds, solutionPolicy } = data
  if (!isId(id) || !isId(type) || !isRecord(title)
    || typeof title.zh !== 'string' || !title.zh.trim()
    || typeof title.en !== 'string' || !title.en.trim()
    || typeof difficulty !== 'string' || !/^D[0-7]$/.test(difficulty)
    || !Array.isArray(profile) || profile.length !== 8
    || !profile.every((n: unknown) => typeof n === 'number' && n >= 0 && n <= 10)
    || typeof required !== 'boolean'
    || !Array.isArray(knowledgeIds) || !knowledgeIds.every(isId)
    || !Array.isArray(ruleArchiveIds) || !ruleArchiveIds.every(isId)
    || (solutionPolicy !== 'unique' && solutionPolicy !== 'multiple' && solutionPolicy !== 'any')) throw invalid()
  return Object.freeze({
    id, type, title: Object.freeze({ zh: title.zh, en: title.en }),
    difficulty: difficulty as PuzzleMeta['difficulty'],
    profile: profile as unknown as Profile, required, knowledgeIds, ruleArchiveIds, solutionPolicy,
  })
}

function readAnswer(raw: unknown): ReadonlyAnswer {
  const value = jsonSnapshot(raw, answerError)
  if (!isRecord(value)) throw answerError()
  if (value.kind === 'text' && typeof value.value === 'string') {
    // Normalization such as case or whitespace belongs to the puzzle.
    return Object.freeze({ kind: 'text', value: value.value })
  }
  if (value.kind === 'state' && value.value !== undefined) {
    return Object.freeze({ kind: 'state', value: value.value as Json })
  }
  throw answerError()
}

function readCost(raw: Cost): Cost {
  const value = jsonSnapshot(raw, moduleDataError)
  if (!isRecord(value)) throw moduleDataError()
  const result: [string, number][] = []
  for (const [key, amount] of Object.entries(value)) {
    if (!isId(key) || typeof amount !== 'number' || amount < 0) throw moduleDataError()
    result.push([key, amount])
  }
  return Object.freeze(Object.fromEntries(result))
}

function readValidation(raw: ValidationResult): ValidationResult {
  const data = jsonSnapshot(raw, moduleDataError)
  if (!isRecord(data) || typeof data.ok !== 'boolean'
    || typeof data.code !== 'string' || !data.code
    || typeof data.feedbackKey !== 'string' || !data.feedbackKey
    || (data.args !== undefined && !isRecord(data.args))) throw moduleDataError()
  const { ok, code, feedbackKey, args } = data
  return Object.freeze(args === undefined ? { ok, code, feedbackKey }
    : { ok, code, feedbackKey, args: args as Record<string, Json> })
}

function transactionRng(seed: Seed, tick: number, start: Seed) {
  let cursor = start
  const context: Context = Object.freeze({
    seed, tick,
    rng: () => {
      cursor = xorshift32(cursor)
      return cursor / 0x1_0000_0000
    },
  })
  return { context, current: () => cursor }
}

function createSession<S extends Json, A extends Json, P extends Json>(
  module: PuzzleModule<S, A, P>, puzzleId: string, options: InstanceOptions,
): PuzzleSession {
  if (!isId(options.instanceId)) throw error('INVALID_INSTANCE_ID', 'invalidInstanceId')
  const { instanceId } = options
  const seed = parseSeed(options.seed)
  const params: DeepReadonly<P> = snapshotOutput<P>(module.parseParams(
    jsonSnapshot(options.params, () => error('INVALID_PARAMS', 'invalidParams')),
  ))
  const normalizedState = (value: S): DeepReadonly<S> => snapshotOutput<S>(module.parseState(jsonSnapshot(value, moduleDataError)))
  const initialRng = transactionRng(seed, 0, seed)
  const initialState = normalizedState(module.initialize(params, initialRng.context))
  let state = initialState
  let rng = initialRng.current()
  let snapshot: PuzzleSnapshot = Object.freeze({
    instanceId, puzzleId, seed, initialState: initialState as unknown as ReadonlyJson, state: initialState as unknown as ReadonlyJson,
    tick: 0, attempts: 0, status: 'READY',
  })

  const rejection = (cause: unknown) => {
    if (!(cause instanceof DecodeError)) throw cause
    return { ok: false as const, feedback: errorFeedback(cause), snapshot }
  }

  return Object.freeze<PuzzleSession>({
    getSnapshot: () => snapshot,
    dispatchAction(raw) {
      if (snapshot.status === 'SOLVED') return rejection(closedError())
      const transaction = transactionRng(seed, snapshot.tick, rng)
      let next: ReturnType<typeof module.reduce>
      try {
        const action = module.parseAction(jsonSnapshot(raw, () => error('INVALID_ACTION', 'invalidAction')))
        next = module.reduce(state, snapshotOutput<A>(action), transaction.context)
      } catch (cause) {
        return rejection(cause)
      }
      // Validate the entire transition before committing state, tick or RNG.
      const cost = readCost(next.cost)
      const accepted = normalizedState(next.state)
      state = accepted
      rng = transaction.current()
      snapshot = Object.freeze({ ...snapshot, state: state as unknown as ReadonlyJson, tick: snapshot.tick + 1, status: 'ACTIVE' })
      return { ok: true, snapshot, cost }
    },
    submitAnswer(raw) {
      if (snapshot.status === 'SOLVED') {
        return { validation: { ok: false, ...errorFeedback(closedError()) }, snapshot }
      }
      let answer: ReadonlyAnswer
      let result: ValidationResult
      try {
        answer = readAnswer(raw)
      } catch (cause) {
        if (!(cause instanceof DecodeError)) throw cause
        result = Object.freeze({ ok: false, ...errorFeedback(cause) })
        snapshot = Object.freeze({ ...snapshot, attempts: snapshot.attempts + 1, status: 'ACTIVE' })
        return { validation: result, snapshot }
      }
      result = readValidation(module.validate(initialState, state, answer))
      snapshot = Object.freeze({
        ...snapshot, attempts: snapshot.attempts + 1, status: result.ok ? 'SOLVED' : 'ACTIVE',
      })
      return { validation: result, snapshot }
    },
  })
}
