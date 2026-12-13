import { DecodeError } from '@decode/core'
import type { Feedback, Json } from '@decode/core'
import type { DeepReadonly } from './contracts.js'

export const error = (code: string, key: string, args?: Feedback['args']) =>
  new DecodeError({ code, feedbackKey: 'sdk.' + key, args })

export function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

// Copy and freeze data without running getters or calling JSON.stringify/toJSON.
// Reject data JSON cannot represent rather than silently changing its meaning.
export function jsonSnapshot(raw: unknown, invalid: () => DecodeError): Json {
  const ancestors = new Set<object>()
  let visited = 0
  function visit(value: unknown, depth: number): Json {
    if (++visited > 50_000 || depth > 64) throw invalid()
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value !== 'object' || value === null || ancestors.has(value)) throw invalid()
    ancestors.add(value)
    try {
      if (Array.isArray(value)) {
        if (value.length > 50_000 || Reflect.ownKeys(value).length !== value.length + 1) throw invalid()
        const array: Json[] = []
        for (let i = 0; i < value.length; i++) array.push(visit(property(value, String(i)), depth + 1))
        Object.freeze(array)
        return array
      }
      if (!isRecord(value)) throw invalid()
      const pairs: [string, Json][] = []
      for (const key of Reflect.ownKeys(value)) {
        if (typeof key !== 'string') throw invalid()
        pairs.push([key, visit(property(value, key), depth + 1)])
      }
      return Object.freeze(Object.fromEntries(pairs))
    } finally {
      ancestors.delete(value)
    }
  }
  function property(value: object, key: string): unknown {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor?.enumerable || !('value' in descriptor)) throw invalid()
    return descriptor.value
  }
  return visit(raw, 0)
}

export function snapshotOutput<T extends Json>(value: T): DeepReadonly<T> {
  // jsonSnapshot preserves the shape of validated JSON and freezes every level.
  return jsonSnapshot(value, () => error('INVALID_MODULE_DATA', 'invalidModuleData')) as DeepReadonly<T>
}

export function errorFeedback(errorValue: DecodeError): Feedback {
  const feedback = errorValue.toJSON()
  if (feedback.args === undefined) return Object.freeze(feedback)
  const args = jsonSnapshot(feedback.args, () =>
    error('INVALID_MODULE_DATA', 'invalidModuleData')) as Record<string, Json>
  return Object.freeze({ ...feedback, args })
}
