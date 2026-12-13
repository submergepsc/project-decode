import { DecodeError } from './errors.js'
import type { Seed } from './types.js'

const uint32Range = 0x1_0000_0000

export function parseSeed(value: unknown): Seed {
  // Validate before bitwise coercion: wrapping or rounding aliases other seeds.
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value >= uint32Range) {
    throw new DecodeError({
      code: 'INVALID_SEED',
      feedbackKey: 'core.invalidSeed',
      args: { min: 1, max: uint32Range - 1 },
    })
  }
  return value as Seed
}

// The replay format depends on these shifts and the unsigned right shift.
// A nonzero input cannot reach zero under this invertible transform.
export function xorshift32(seed: number): Seed {
  let x: number = parseSeed(seed)
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  return (x >>> 0) as Seed
}

export function createRng(seed: number): () => number {
  let state = parseSeed(seed)
  return () => {
    state = xorshift32(state)
    return state / uint32Range
  }
}
