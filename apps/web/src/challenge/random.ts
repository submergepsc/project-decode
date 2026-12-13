import { createRng, DecodeError } from '@decode/core'

// Keep the challenge template's RangeError contract at the core boundary.
export function rng(seed:number):()=>number {
  try { return createRng(seed) }
  catch (cause) {
    if (cause instanceof DecodeError) throw new RangeError('INVALID_SEED', { cause })
    throw cause
  }
}
