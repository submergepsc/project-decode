import assert from 'node:assert/strict'
import test from 'node:test'
import { admit } from './index.ts'

const reject = ['Invalid choice', 'Invalid choice']
const specFor = seed => JSON.stringify({ fixture: 'test', seed })
const make = (overrides = {}) => ({
  id: 'gate-fixture',
  generate: specFor,
  initial: () => '',
  isDraft: (_, draft) => ['', 'A', 'B', 'alias-A', 'wrong'].includes(draft),
  check: (_, draft) => ['A', 'B', 'alias-A'].includes(draft) || reject,
  solve: () => ({ status: 'UNIQUE', witnesses: ['A'] }),
  ...overrides,
})
const failure = reason => ({ ok: false, reason })

test('UNIQUE is admitted only after the generated spec is given to an independent solver and checker', () => {
  const events = []
  const engine = make({
    generate(seed) { events.push('generate'); return specFor(seed) },
    check(spec, draft) {
      assert.equal(spec, specFor(1))
      events.push('check ' + draft)
      return draft === 'A' || reject
    },
    solve(spec, expired) {
      assert.equal(spec, specFor(1))
      assert.equal(expired(), false)
      events.push('solve')
      return { status: 'UNIQUE', witnesses: ['A'] }
    },
  })
  assert.deepEqual(admit(engine, 1), { ok: true, spec: specFor(1), initial: '', solution: 'A', status: 'UNIQUE' })
  assert.deepEqual(events, ['generate', 'check ', 'solve', 'check A'])
  for (const witnesses of [[], ['A', 'B'], ['wrong'], [42]]) {
    assert.deepEqual(admit(make({ solve: () => ({ status: 'UNIQUE', witnesses }) }), 1), failure('INVALID'))
  }
})

test('MULTIPLE requires separately validated, distinct witnesses', () => {
  const engine = make({ solve: () => ({ status: 'MULTIPLE', witnesses: ['B', 'A'] }) })
  assert.deepEqual(admit(engine, 1), { ok: true, spec: specFor(1), initial: '', solution: 'B', status: 'MULTIPLE' })
  for (const witnesses of [['A'], ['A', 'A'], ['A', 'B', 'wrong'], ['A', 'bad-format']]) {
    assert.deepEqual(admit(make({ solve: () => ({ status: 'MULTIPLE', witnesses }) }), 1), failure('INVALID'))
  }
})

test('MULTIPLE normalizes equivalent answer encodings when the engine supplies a semantic key', () => {
  const canonicalize = (_, draft) => draft === 'alias-A' ? 'A' : draft
  assert.deepEqual(admit(make({
    canonicalize, solve: () => ({ status: 'MULTIPLE', witnesses: ['A', 'alias-A'] }),
  }), 1), failure('INVALID'))
  assert.equal(admit(make({
    canonicalize, solve: () => ({ status: 'MULTIPLE', witnesses: ['A', 'alias-A', 'B'] }),
  }), 1).status, 'MULTIPLE')
})

test('UNSAT is rejected, and a claimed completed contradiction cannot carry a witness', () => {
  assert.deepEqual(admit(make({ solve: () => ({ status: 'UNSAT', witnesses: [] }) }), 1), failure('UNSAT'))
  assert.deepEqual(admit(make({ solve: () => ({ status: 'UNSAT', witnesses: ['A'] }) }), 1), failure('INVALID'))
})

test('UNKNOWN and SAT never pass the randomized gate even with a valid existence witness', () => {
  for (const status of ['UNKNOWN', 'SAT']) {
    for (const witnesses of [[], ['A']]) {
      assert.deepEqual(admit(make({ solve: () => ({ status, witnesses }) }), 1), failure('UNKNOWN'))
    }
  }
  assert.deepEqual(admit(make({ solve: () => ({ status: 'OTHER', witnesses: ['A'] }) }), 1), failure('INVALID'))
})

test('TIMEOUT rejects found witnesses and stops generation for an already expired request', () => {
  const engine = make({ solve: () => ({ status: 'TIMEOUT', witnesses: ['A'] }) })
  assert.deepEqual(admit(engine, 1), failure('TIMEOUT'))
  let ran = false
  assert.deepEqual(admit(make({ generate: () => { ran = true; return specFor(1) } }), 1, 0), failure('TIMEOUT'))
  assert.equal(ran, false)
})

test('cooperative deadline stops a late success and checks time used by witness validation', () => {
  let started = false
  const late = make({
    solve(_, expired) {
      started = true
      while (!expired()) { /* Deliberately exhaust the bounded test budget. */ }
      return { status: 'UNIQUE', witnesses: ['A'] }
    },
  })
  assert.deepEqual(admit(late, 1, 45), failure('TIMEOUT'))
  assert.equal(started, true)
  const validation = make({
    check(_, draft) {
      if (draft === '') return reject
      const end = performance.now() + 60
      while (performance.now() < end) { /* Simulate an expensive independent check. */ }
      return true
    },
  })
  assert.deepEqual(admit(validation, 1, 35), failure('TIMEOUT'))
})

test('invalid seeds, malformed specs, solved starts and parser failures close the gate', () => {
  let reached = 0
  const engine = make({ generate: () => { reached++; return specFor(1) } })
  for (const seed of [0, -1, 2.25, 0x1_0000_0000, NaN, Infinity, '1']) {
    assert.deepEqual(admit(engine, seed), failure('INVALID'))
  }
  assert.equal(reached, 0)
  assert.deepEqual(admit(engine, 1, NaN), failure('INVALID'))
  for (const spec of ['', '  ', '\0', 7, 'x'.repeat(65_537)]) {
    assert.deepEqual(admit(make({ generate: () => spec }), 1), failure('INVALID'))
  }
  for (const initial of ['bad-format', 7, 'A']) {
    assert.deepEqual(admit(make({ initial: () => initial }), 1), failure('INVALID'))
  }
  assert.deepEqual(admit(make({ initial: () => { throw Error('bad spec') } }), 1), failure('INVALID'))
  assert.deepEqual(admit(make({ solve: () => ({ status: 'UNIQUE', witnesses: null }) }), 1), failure('INVALID'))
  assert.equal(admit(make(), 0xffff_ffff).ok, true)
})
