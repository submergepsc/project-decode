// Run from the project root: node apps/web/src/challenge/gate/batch.mjs
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { engines } from '../engines.ts'
import { admit } from './index.ts'

const fixed = [1, 0x1234_abcd, 0xffff_ffff]
function samples() {
  const seen = new Set(fixed)
  // Fixed base for wholly reproducible pseudo-random sampling and error reports.
  let state = 0x91e1_0da5
  while (seen.size < fixed.length + 100) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    seen.add(state >>> 0)
  }
  return [...seen]
}
const percentile95 = times => [...times].sort((a, b) => a - b)[Math.ceil(times.length * .95) - 1]
const noiseKeys = new Set(['seed', '_seed', 'generationSeed', 'instanceId'])
function semanticSpec(spec) {
  function normalize(value) {
    if (Array.isArray(value)) return value.map(normalize)
    if (!value || typeof value !== 'object') return value
    return Object.fromEntries(Object.keys(value).sort().filter(key => !noiseKeys.has(key))
      .map(key => [key, normalize(value[key])]))
  }
  try { return JSON.stringify(normalize(JSON.parse(spec))) } catch { return spec }
}
const seeds = samples()
assert.ok(Array.isArray(engines) && engines.length >= 3, 'T06 needs at least three templates')
assert.equal(new Set(engines.map(engine => engine.id)).size, engines.length, 'engine IDs must be distinct')

const metrics = []
for (const engine of engines) {
  const variants = new Set()
  const interactive = new Set()
  const durations = []
  const counts = { UNIQUE: 0, MULTIPLE: 0 }
  for (const seed of seeds) {
    const label = engine.id + ' seed ' + seed
    const start = performance.now()
    const result = admit(engine, seed)
    durations.push(performance.now() - start)
    assert.equal(result.ok, true, label + ' admission failed: ' + (result.reason ?? 'unknown'))
    assert.ok(result.status === 'UNIQUE' || result.status === 'MULTIPLE', label + ' was not classified')
    assert.equal(engine.isDraft(result.spec, result.solution), true, label + ' witness format')
    assert.equal(engine.check(result.spec, result.solution), true, label + ' independent witness check')
    const again = admit(engine, seed)
    assert.deepEqual(again, result, label + ' is not repeatable')
    variants.add(semanticSpec(result.spec))
    interactive.add(JSON.stringify([result.initial, result.solution]))
    counts[result.status]++
  }
  assert.ok(variants.size > 1 || interactive.size > 1, engine.id + ' showed only seed/id metadata variation')
  assert.equal(admit(engine, 0).ok, false, engine.id + ' accepted invalid seed')
  assert.equal(admit({ ...engine, generate: () => '{"malformed_challenge_sample":true' }, fixed[0]).ok,
    false, engine.id + ' accepted malformed generated spec')
  assert.equal(admit({
    ...engine, solve: () => ({ status: 'UNIQUE', witnesses: ['\0'] }),
  }, fixed[0]).ok, false, engine.id + ' accepted malformed solver witness')

  const p95 = percentile95(durations)
  assert.ok(p95 <= 3_000, engine.id + ' p95 exceeded 3 s: ' + p95.toFixed(1) + ' ms')
  metrics.push({
    template: engine.id, fixed: fixed.length, random: seeds.length - fixed.length,
    semanticVariants: variants.size, draftOrSolutionVariants: interactive.size,
    unique: counts.UNIQUE, multiple: counts.MULTIPLE,
    p95_ms: Number(p95.toFixed(2)), max_ms: Number(Math.max(...durations).toFixed(2)),
  })
}
console.table(metrics)
