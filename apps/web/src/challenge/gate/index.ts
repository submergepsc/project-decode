import type { Admission, Engine } from '../types.ts'

const hardBudgetMs = 5_000
const maxSerializedLength = 64 * 1024
const maxWitnesses = 64

type CapableEngine = Engine & {
  // Optional when solve() already emits one canonical string per semantic solution.
  canonicalize?: (spec: string, draft: string) => string
}

const fail = (reason: Extract<Admission, { ok: false }>['reason']): Admission => ({ ok: false, reason })
const boundedText = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= maxSerializedLength && !value.includes('\0')

/**
 * Offline admission only. The solver establishes the category; the independent
 * player validator checks every witness. A worker must still terminate a
 * synchronous engine that ignores the cooperative stop callback.
 */
export function admit(engine: Engine, seed: number, budgetMs = hardBudgetMs): Admission {
  if (!Number.isInteger(seed) || seed < 1 || seed > 0xffff_ffff || !Number.isFinite(budgetMs)) return fail('INVALID')
  if (budgetMs <= 0) return fail('TIMEOUT')
  const deadline = performance.now() + Math.min(budgetMs, hardBudgetMs)
  const expired = () => performance.now() >= deadline
  const stopped = (reason: 'INVALID' | 'UNSAT' | 'UNKNOWN' = 'INVALID') =>
    fail(expired() ? 'TIMEOUT' : reason)
  try {
    if (expired()) return fail('TIMEOUT')
    const spec: unknown = engine.generate(seed)
    if (expired()) return fail('TIMEOUT')
    if (!boundedText(spec) || !spec.trim()) return fail('INVALID')

    const initial: unknown = engine.initial(spec)
    if (expired()) return fail('TIMEOUT')
    if (!boundedText(initial) || engine.isDraft(spec, initial) !== true) return stopped()
    if (expired()) return fail('TIMEOUT')
    // A generated challenge must not be a solved starter board.
    const initialVerdict = engine.check(spec, initial)
    if (expired()) return fail('TIMEOUT')
    if (initialVerdict === true || !Array.isArray(initialVerdict) || initialVerdict.length !== 2
      || initialVerdict.some(text => typeof text !== 'string')) return fail('INVALID')

    const solved = engine.solve(spec, expired)
    if (expired()) return fail('TIMEOUT')
    if (!solved || !Array.isArray(solved.witnesses) || solved.witnesses.length > maxWitnesses) return fail('INVALID')
    const { status, witnesses } = solved
    if (status === 'TIMEOUT') return fail('TIMEOUT')
    if (status === 'UNSAT') return fail(witnesses.length === 0 ? 'UNSAT' : 'INVALID')
    // A witness can certify existence without establishing when alternatives exist.
    if (status === 'SAT' || status === 'UNKNOWN') return fail('UNKNOWN')
    if (status !== 'UNIQUE' && status !== 'MULTIPLE') return fail('INVALID')
    if ((status === 'UNIQUE' && witnesses.length !== 1) || (status === 'MULTIPLE' && witnesses.length < 2)) {
      return fail('INVALID')
    }

    const normalized = new Set<string>()
    const normalize = (engine as CapableEngine).canonicalize
    let solution: string | undefined
    for (const witness of witnesses) {
      if (expired()) return fail('TIMEOUT')
      if (!boundedText(witness) || engine.isDraft(spec, witness) !== true) return stopped()
      if (expired()) return fail('TIMEOUT')
      if (engine.check(spec, witness) !== true) return stopped()
      if (expired()) return fail('TIMEOUT')
      const key: unknown = normalize === undefined ? witness : normalize.call(engine, spec, witness)
      if (expired()) return fail('TIMEOUT')
      if (!boundedText(key)) return fail('INVALID')
      normalized.add(key)
      solution ??= witness
    }
    if (solution === undefined || (status === 'MULTIPLE' && normalized.size < 2)) return fail('INVALID')
    return expired() ? fail('TIMEOUT') : { ok: true, spec, initial, solution, status }
  } catch {
    return stopped()
  }
}
