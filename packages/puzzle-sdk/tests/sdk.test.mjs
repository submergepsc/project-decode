import assert from 'node:assert/strict'
import test from 'node:test'
import { DecodeError } from '@decode/core'
import { createPuzzleRegistry } from '../dist/index.js'
import { createSdkDemoRegistry, sdkDemo } from '../dist/examples.js'

const setup = (kind, id = `test-${kind}`) => {
  const registry = createSdkDemoRegistry()
  const demo = sdkDemo[kind]
  return registry.createInstance(demo.id, { ...demo, instanceId: id })
}

function rig(overrides = {}, options = {}) {
  const registry = createPuzzleRegistry()
  const fixture = {
    meta: {
      id: 'test-rng', type: 'test', title: { zh: '测试', en: 'Test' }, difficulty: 'D0',
      profile: [0, 0, 0, 0, 0, 0, 0, 0], required: false,
      knowledgeIds: [], ruleArchiveIds: [], solutionPolicy: 'any',
    },
    parseParams: raw => raw,
    initialize: (params, context) => ({ nested: { draws: [context.rng()] }, ...params }),
    parseState: raw => raw,
    parseAction: raw => raw,
    reduce(state, action, context) {
      const draw = context.rng()
      if (action.reject) throw new DecodeError({ code: 'REJECT', feedbackKey: 'test.reject' })
      return {
        state: { nested: { draws: [...state.nested.draws, draw] } },
        cost: { steps: action.badCost ? -1 : 1 },
      }
    },
    validate: () => ({ ok: true, code: 'OK', feedbackKey: 'test.ok' }),
    ...overrides,
  }
  registry.register(fixture)
  return {
    registry, fixture,
    session: registry.createInstance(fixture.meta.id, { seed: 9, params: {}, instanceId: 'run', ...options }),
  }
}

test('registry lists immutable metadata, denies unknown IDs and duplicate registration', () => {
  const { registry, fixture } = rig()
  const meta = registry.get('test-rng')
  fixture.meta.title.en = 'Modified after registration'
  assert.equal(meta.title.en, 'Test')
  assert.throws(() => { meta.profile[0] = 9 }, TypeError)
  assert.throws(() => registry.list().push(meta), TypeError)
  assert.throws(() => registry.register(fixture), { code: 'DUPLICATE_PUZZLE' })
  assert.throws(() => registry.get('unknown'), { code: 'UNKNOWN_PUZZLE' })
  const demos = createSdkDemoRegistry()
  assert.deepEqual(demos.list().map(m => m.type), ['text', 'state'])
})

test('registry rejects malformed author metadata before registering', () => {
  const { registry, fixture } = rig()
  const meta = { ...fixture.meta, id: 'invalid-meta', profile: [1] }
  assert.throws(() => registry.register({ ...fixture, meta }), { code: 'INVALID_METADATA' })
  assert.throws(() => registry.get(meta.id), { code: 'UNKNOWN_PUZZLE' })
  assert.throws(() => registry.register({ ...fixture, meta: { ...fixture.meta, title: { en: 'Missing zh' } } }), {
    code: 'INVALID_METADATA',
  })
})

test('creation validates instance ID, nonzero seed and puzzle parameters', () => {
  const registry = createSdkDemoRegistry()
  const options = { instanceId: 'trial', seed: 1, params: { hex: '2A' } }
  assert.throws(() => registry.createInstance(sdkDemo.text.id, { ...options, instanceId: '' }), {
    code: 'INVALID_INSTANCE_ID',
  })
  assert.throws(() => registry.createInstance(sdkDemo.text.id, { ...options, seed: 0 }), { code: 'INVALID_SEED' })
  assert.throws(() => registry.createInstance(sdkDemo.text.id, { ...options, params: { hex: 'GG' } }), {
    code: 'INVALID_PARAMS',
  })
})

test('text end to end distinguishes malformed, wrong and equivalent valid answers', () => {
  const session = setup('text')
  assert.equal(session.getSnapshot().status, 'READY')
  assert.equal(session.submitAnswer({ kind: 'text', value: 42 }).validation.code, 'INVALID_ANSWER')
  assert.equal(session.submitAnswer({ kind: 'text', value: '2A' }).validation.code, 'FORMAT')
  assert.equal(session.submitAnswer({ kind: 'text', value: '41' }).validation.code, 'WRONG_VALUE')
  const solved = session.submitAnswer({ kind: 'text', value: ' 042 ' })
  assert.equal(solved.validation.ok, true)
  assert.equal(solved.snapshot.status, 'SOLVED')
  assert.equal(solved.snapshot.attempts, 4)
  assert.equal(solved.snapshot.tick, 0)
  assert.equal(solved.snapshot.state.hex, '2A')
  assert.equal(session.submitAnswer({ kind: 'text', value: '42' }).validation.code, 'ALREADY_SOLVED')
  assert.equal(session.dispatchAction({}).feedback.code, 'ALREADY_SOLVED')
  assert.strictEqual(session.getSnapshot(), solved.snapshot)
})

test('dial end to end applies typed reducer steps and checks final physical state', () => {
  const session = setup('dial')
  const initial = session.getSnapshot()
  assert.equal(initial.state.position, 1)
  assert.equal(session.submitAnswer({ kind: 'state', value: { position: 3 } }).validation.code, 'STATE_MISMATCH')
  assert.equal(session.submitAnswer({ kind: 'state', value: { position: 1 } }).validation.code, 'INCOMPLETE')
  assert.equal(session.dispatchAction({ direction: 1 }).snapshot.state.position, 2)
  const second = session.dispatchAction({ direction: 1 })
  assert.equal(second.ok, true)
  assert.equal(second.snapshot.state.position, 3)
  assert.equal(second.cost.steps, 1)
  assert.equal(second.snapshot.tick, 2)
  assert.equal(initial.state.position, 1)
  const result = session.submitAnswer({ kind: 'state', value: { position: 3 } })
  assert.equal(result.validation.ok, true)
  assert.equal(result.snapshot.status, 'SOLVED')
  assert.equal(result.snapshot.attempts, 3)
})

test('malformed and out-of-range actions do not advance state, counters or cost', () => {
  const session = setup('dial')
  assert.equal(session.dispatchAction({ direction: -1 }).snapshot.state.position, 0)
  const prior = session.getSnapshot()
  const invalid = session.dispatchAction({ direction: 10 })
  const blocked = session.dispatchAction({ direction: -1 })
  assert.equal(invalid.feedback.code, 'INVALID_ACTION')
  assert.equal(blocked.feedback.code, 'OUT_OF_RANGE')
  assert.equal('cost' in blocked, false)
  assert.strictEqual(invalid.snapshot, prior)
  assert.strictEqual(blocked.snapshot, prior)
  assert.equal(blocked.snapshot.tick, 1)
  assert.equal(session.dispatchAction({ direction: 1 }).snapshot.state.position, 1)
})

test('same puzzle can run in isolated sessions', () => {
  const a = setup('dial', 'a')
  const b = setup('dial', 'b')
  a.dispatchAction({ direction: 1 })
  assert.equal(a.getSnapshot().state.position, 2)
  assert.equal(b.getSnapshot().state.position, 1)
  assert.equal(b.getSnapshot().attempts, 0)
  assert.equal(b.getSnapshot().instanceId, 'b')
})

test('RNG draws are deterministic and failed actions do not consume a draw', () => {
  const a = rig().session
  const b = rig().session
  const c = rig({}, { seed: 10 }).session
  assert.notDeepEqual(a.getSnapshot().initialState, c.getSnapshot().initialState)
  assert.equal(a.dispatchAction({ reject: true }).feedback.code, 'REJECT')
  assert.equal(a.dispatchAction({}).ok, true)
  assert.equal(b.dispatchAction({}).ok, true)
  assert.deepEqual(a.getSnapshot(), b.getSnapshot())
})

test('invalid module transition cost or state does not commit a partial transition', () => {
  const validateState = data => {
    if (data.invalid) throw new DecodeError({ code: 'INVALID_STATE', feedbackKey: 'test.invalidState' })
    return data
  }
  const original = rig().fixture.reduce
  const a = rig({
    parseState: validateState,
    reduce(state, action, context) {
      const next = original(state, action, context)
      return action.badState ? { ...next, state: { invalid: true } } : next
    },
  }).session
  const b = rig().session
  const before = a.getSnapshot()
  assert.throws(() => a.dispatchAction({ badCost: true }), { code: 'INVALID_MODULE_DATA' })
  assert.throws(() => a.dispatchAction({ badState: true }), { code: 'INVALID_STATE' })
  assert.strictEqual(a.getSnapshot(), before)
  assert.deepEqual(a.dispatchAction({}).snapshot, b.dispatchAction({}).snapshot)
})

test('JSON boundaries do not execute getters and reject cycles, sparse arrays and non-finite numbers', () => {
  let called = false
  const getter = { get direction() { called = true; return 1 } }
  const cyclic = {}
  cyclic.value = cyclic
  const session = setup('dial')
  const before = session.getSnapshot()
  for (const input of [getter, cyclic, [, 1], { direction: Infinity }]) {
    const result = session.dispatchAction(input)
    assert.equal(result.feedback.code, 'INVALID_ACTION')
    assert.strictEqual(result.snapshot, before)
  }
  assert.equal(called, false)
})

test('registered state is detached from references retained by the module and immutable', () => {
  const external = { nested: { draws: [1] } }
  const session = rig({ initialize: () => external }).session
  const first = session.getSnapshot()
  external.nested.draws.push(2)
  assert.deepEqual(first.state.nested.draws, [1])
  assert.throws(() => { first.state.nested.draws[0] = 3 }, TypeError)
  assert.throws(() => { first.tick = 4 }, TypeError)
  session.dispatchAction({})
  assert.deepEqual(first.initialState.nested.draws, [1])
})

test('a broken validator fails without committing a misleading result', () => {
  const session = rig({ validate: () => ({ ok: 'true', code: 'OK', feedbackKey: 'test.ok' }) }).session
  const before = session.getSnapshot()
  assert.throws(() => session.submitAnswer({ kind: 'state', value: {} }), { code: 'INVALID_MODULE_DATA' })
  assert.strictEqual(session.getSnapshot(), before)
})
