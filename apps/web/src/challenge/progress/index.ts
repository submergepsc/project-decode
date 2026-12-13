import type { Engine } from '../types.ts'

export type Session = {
  seed: number
  spec: string
  history: string[]
  cursor: number
  hints: number
  errors: number
  result: null | 'solved' | 'assisted'
}

export type Action =
  | { type: 'edit'; value: string }
  | { type: 'undo' | 'redo' | 'hint' | 'wrong' | 'restart' | 'solved' }
  | { type: 'assist'; value: string }

type Clear = NonNullable<Session['result']>
type Envelope = { version: 1; active: Session | null; best: Record<string, Clear> }
type StoragePort = { getItem(key: string): string | null; setItem(key: string, value: string): void }

export const storageKeyPrefix = 'decode.challenge.progress.v1.'

const kinds = new Set(['lights', 'order', 'paths'])
const historyLimit = 256
const sourceLimit = 64 * 1024
const persistedLimit = 8 * 1024 * 1024
const cache = new Map<string, Envelope>()
// A quota or write error can leave older durable data readable. Do not prefer it
// to a newer in-memory revision until a subsequent write succeeds.
const dirty = new Set<string>()

const seedOK = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 0xffff_ffff

const textOK = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= sourceLimit && !value.includes('\0')

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const clearOK = (value: unknown): value is Clear => value === 'solved' || value === 'assisted'

function structural(value: unknown): value is Session {
  if (!record(value)) return false
  const { seed, spec, history, cursor, hints, errors, result } = value
  return seedOK(seed) && textOK(spec) && spec.trim().length > 0
    && Array.isArray(history) && history.length > 0 && history.length <= historyLimit
    && Array.from(history, textOK).every(Boolean)
    && typeof cursor === 'number' && Number.isInteger(cursor) && cursor >= 0 && cursor < history.length
    && typeof hints === 'number' && Number.isInteger(hints) && hints >= 0 && hints <= 6
    && typeof errors === 'number' && Number.isSafeInteger(errors) && errors >= 0
    && (result === null || (hints === 6 ? result === 'assisted' : result === 'solved'))
}

function local(): StoragePort | undefined {
  return (globalThis as typeof globalThis & { readonly localStorage?: StoragePort }).localStorage
}

function blank(): Envelope {
  return { version: 1, active: null, best: Object.create(null) }
}

function read(id: string): Envelope {
  if (!kinds.has(id)) return blank()
  if (dirty.has(id)) return cache.get(id) ?? blank()
  let raw: string | null
  try {
    const storage = local()
    if (!storage) return cache.get(id) ?? blank()
    raw = storage.getItem(storageKeyPrefix + id)
  } catch {
    return cache.get(id) ?? blank()
  }
  if (raw === null || raw.length > persistedLimit) return blank()
  try {
    const value: unknown = JSON.parse(raw)
    if (!record(value) || value.version !== 1) return blank()
    const candidate = blank()
    if (structural(value.active)) candidate.active = value.active
    if (record(value.best)) {
      for (const [key, result] of Object.entries(value.best)) {
        const seed = Number(key)
        if (clearOK(result) && seedOK(seed) && String(seed) === key) candidate.best[key] = result
      }
    }
    cache.set(id, candidate)
    return candidate
  } catch {
    // Malformed JSON should not resurrect a save from a previous durable read.
    return blank()
  }
}

function start(engine: Engine, seed: number, spec: string): Session {
  return { seed, spec, history: [engine.initial(spec)], cursor: 0, hints: 0, errors: 0, result: null }
}

function isDraft(engine: Engine, spec: string, value: string): boolean {
  if (!textOK(value)) return false
  try { return engine.isDraft(spec, value) === true } catch { return false }
}

function correct(engine: Engine, spec: string, value: string): boolean {
  if (!isDraft(engine, spec, value)) return false
  try { return engine.check(spec, value) === true } catch { return false }
}

/** Resume only after caller has independently admitted the seed and spec. */
export function resume(engine: Engine, seed: number, spec: string): Session {
  const last = read(engine.id).active
  if (!last || last.seed !== seed || last.spec !== spec
    || !last.history.every(draft => isDraft(engine, spec, draft))) return start(engine, seed, spec)
  const draft = last.history[last.cursor]!
  if (last.result !== null && !correct(engine, spec, draft)) return start(engine, seed, spec)
  return { ...last, history: [...last.history] }
}

export function active(id: string): number | null {
  return read(id).active?.seed ?? null
}

export function save(id: string, session: Session): boolean {
  if (!kinds.has(id) || !structural(session)) return false
  const { best } = read(id)
  const previous = best[String(session.seed)]
  if (session.result !== null && (previous === undefined || session.result === 'solved')) {
    best[String(session.seed)] = session.result
  }
  const snapshot: Envelope = { version: 1, active: { ...session, history: [...session.history] }, best }
  cache.set(id, snapshot)
  try {
    const storage = local()
    if (storage) {
      storage.setItem(storageKeyPrefix + id, JSON.stringify(snapshot))
      dirty.delete(id)
      return true
    }
  } catch { /* The active game can keep playing in memory. */ }
  dirty.add(id)
  return false
}

export function stats(id: string): { solved: number; assisted: number } {
  const result = { solved: 0, assisted: 0 }
  for (const state of Object.values(read(id).best)) result[state]++
  return result
}

function withDraft(session: Session, draft: string): Session {
  if (draft === session.history[session.cursor]) return session
  const history = [...session.history.slice(0, session.cursor + 1), draft].slice(-historyLimit)
  return { ...session, history, cursor: history.length - 1 }
}

/** No persistence side effects. A new edit after undo discards the redo branch. */
export function act(engine: Engine, session: Session, action: Action): Session {
  if (action.type === 'restart') return start(engine, session.seed, session.spec)
  if (session.result !== null) return session
  switch (action.type) {
    case 'edit': return isDraft(engine, session.spec, action.value) ? withDraft(session, action.value) : session
    case 'undo': return session.cursor > 0 ? { ...session, cursor: session.cursor - 1 } : session
    case 'redo': return session.cursor + 1 < session.history.length ? { ...session, cursor: session.cursor + 1 } : session
    case 'hint': return session.hints < 6 ? { ...session, hints: session.hints + 1 } : session
    case 'wrong': return session.errors < Number.MAX_SAFE_INTEGER ? { ...session, errors: session.errors + 1 } : session
    case 'solved': {
      const draft = session.history[session.cursor]
      return draft !== undefined && correct(engine, session.spec, draft)
        ? { ...session, result: session.hints === 6 ? 'assisted' : 'solved' } : session
    }
    case 'assist': return session.hints === 6 && correct(engine, session.spec, action.value)
      ? { ...withDraft(session, action.value), result: 'assisted' } : session
  }
}
