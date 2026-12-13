import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act, active, resume, save, stats, storageKeyPrefix } from './index.ts'

const cases = new Set(['starter', 'mid', 'side', 'answer', 'other-answer'])
function makeEngine(id) {
  return {
    id,
    generate: seed => 'seed-' + seed,
    initial: () => 'starter',
    isDraft: (_spec, draft) => cases.has(draft),
    check: (_spec, draft) => draft === 'answer' || draft === 'other-answer' ? true : ['未匹配', 'Not correct'],
    solve: () => ({ status: 'MULTIPLE', witnesses: ['answer', 'other-answer'] }),
  }
}
const lights = makeEngine('lights')
const order = makeEngine('order')
const paths = makeEngine('paths')
const store = new Map()
let failReads = false
let failWrites = false
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem(key) {
      if (failReads) throw new Error('blocked')
      return store.get(key) ?? null
    },
    setItem(key, value) {
      if (failWrites) throw new Error('quota')
      store.set(key, value)
    },
  },
})
const get = (engine, seed) => resume(engine, seed, engine.generate(seed))
const op = (engine, session, type) => act(engine, session, { type })
const edit = (engine, session, value) => act(engine, session, { type: 'edit', value })
const apply = (engine, session, value) => act(engine, session, { type: 'assist', value })
const hint = (engine, session, n) => {
  for (let i = 0; i < n; i++) session = op(engine, session, 'hint')
  return session
}

test('undo/redo only affect the draft; a branch clears redo without undoing hints or misses', () => {
  const start = get(lights, 9)
  const first = edit(lights, start, 'mid')
  const second = edit(lights, first, 'answer')
  assert.deepEqual(start.history, ['starter'])
  assert.equal(edit(lights, second, 'invalid'), second)
  assert.equal(edit(lights, second, 'answer'), second)
  const marked = op(lights, hint(lights, second, 2), 'wrong')
  const undone = op(lights, marked, 'undo')
  assert.equal(undone.history[undone.cursor], 'mid')
  assert.equal(op(lights, undone, 'redo').history[marked.cursor], 'answer')
  assert.equal(undone.hints, 2)
  assert.equal(undone.errors, 1)
  const branch = edit(lights, undone, 'side')
  assert.deepEqual(branch.history, ['starter', 'mid', 'side'])
  assert.equal(op(lights, branch, 'redo'), branch)
  assert.equal(op(lights, start, 'undo'), start)
})

test('invalid submissions cannot complete; H6 remains assisted on manual fill or witness apply', () => {
  const first = get(lights, 11)
  assert.equal(op(lights, first, 'solved'), first)
  assert.equal(apply(lights, first, 'answer'), first)
  const direct = op(lights, edit(lights, first, 'other-answer'), 'solved')
  assert.equal(direct.result, 'solved')
  assert.equal(op(lights, direct, 'undo'), direct)
  const revealed = hint(lights, first, 7)
  assert.equal(revealed.hints, 6)
  assert.equal(apply(lights, revealed, 'mid'), revealed)
  const helped = apply(lights, revealed, 'other-answer')
  assert.equal(helped.result, 'assisted')
  assert.equal(helped.history[helped.cursor], 'other-answer')
  const edited = edit(lights, edit(lights, revealed, 'mid'), 'answer')
  const manual = op(lights, op(lights, op(lights, edited, 'undo'), 'redo'), 'solved')
  assert.equal(manual.result, 'assisted')
  assert.equal(manual.hints, 6)
  assert.deepEqual(op(lights, manual, 'restart'), get(lights, 11))
})

test('each type resumes its last admitted seed and exact spec with cursor and full draft history', () => {
  store.clear()
  const puzzle = op(lights, op(lights, edit(lights, edit(lights, get(lights, 12), 'mid'), 'side'), 'undo'), 'wrong')
  assert.equal(save('lights', puzzle), true)
  const ordered = hint(order, edit(order, get(order, 16), 'side'), 1)
  assert.equal(save('order', ordered), true)
  assert.equal(active('lights'), 12)
  assert.equal(active('order'), 16)
  assert.equal(active('paths'), null)
  assert.deepEqual(get(lights, 12), puzzle)
  assert.deepEqual(get(order, 16), ordered)
  assert.equal(get(lights, 13).history.length, 1)
  assert.equal(resume(lights, 12, 'new-definition').history.length, 1)
  assert.equal(op(lights, get(lights, 12), 'redo').history[2], 'side')
  assert.equal(save('other', puzzle), false)
  assert.equal(active('other'), null)
})

test('deduplication is by type and seed; valid independent replay upgrades but does not downgrade', () => {
  store.clear()
  const first = get(paths, 41)
  const helped = apply(paths, hint(paths, first, 6), 'answer')
  assert.equal(save('paths', helped), true)
  save('paths', helped)
  assert.deepEqual(stats('paths'), { solved: 0, assisted: 1 })
  const restart = op(paths, helped, 'restart')
  save('paths', restart)
  assert.deepEqual(stats('paths'), { solved: 0, assisted: 1 })
  const clear = op(paths, edit(paths, restart, 'other-answer'), 'solved')
  save('paths', clear)
  save('paths', helped)
  assert.deepEqual(stats('paths'), { solved: 1, assisted: 0 })
  const orderSameSeed = op(order, edit(order, get(order, 41), 'answer'), 'solved')
  const next = op(paths, edit(paths, get(paths, 42), 'answer'), 'solved')
  save('order', orderSameSeed)
  save('paths', next)
  assert.deepEqual(stats('order'), { solved: 1, assisted: 0 })
  assert.deepEqual(stats('paths'), { solved: 2, assisted: 0 })
  assert.equal(active('paths'), 42)
})

test('malformed or incompatible saves use the accepted initial draft', () => {
  store.clear()
  const key = storageKeyPrefix + 'lights'
  const write = (active, best = {}) => store.set(key, JSON.stringify({ version: 1, active, best }))
  const initial = get(lights, 20)
  write({ ...initial, history: ['starter', 'garbage'] })
  assert.deepEqual(get(lights, 20), initial)
  write({ ...initial, result: 'solved' })
  assert.deepEqual(get(lights, 20), initial)
  write({ ...initial, history: ['answer'], result: 'solved' })
  assert.equal(get(lights, 20).result, 'solved')
  write({ ...initial, cursor: 2 })
  assert.equal(active('lights'), null)
  store.set(key, '{not json')
  assert.deepEqual(get(lights, 20), initial)
  store.set(key, JSON.stringify({ version: 9, active: initial }))
  assert.equal(active('lights'), null)
  write(initial, { 1: 'solved', 2: 'assisted', '02': 'solved', 0: 'solved', garbage: 'assisted' })
  assert.deepEqual(stats('lights'), { solved: 1, assisted: 1 })
})

test('history remains bounded and the newest safe undo state survives storage', () => {
  const first = get(order, 35)
  let current = first
  for (let i = 0; i < 300; i++) current = edit(order, current, i % 2 ? 'mid' : 'side')
  assert.equal(current.history.length, 256)
  assert.equal(current.cursor, 255)
  assert.equal(current.history.at(-1), 'mid')
  current = op(order, current, 'undo')
  save('order', current)
  assert.equal(get(order, 35).history.at(-2), 'side')
  assert.equal(get(order, 35).cursor, 254)
})

test('storage failures fall back to the latest in-memory revision, even when old durable data is readable', () => {
  store.clear()
  const previous = get(paths, 70)
  assert.equal(save('paths', previous), true)
  failReads = true
  assert.deepEqual(get(paths, 70), previous)
  failReads = false
  const newer = op(paths, edit(paths, get(paths, 71), 'answer'), 'solved')
  failWrites = true
  assert.equal(save('paths', newer), false)
  assert.equal(active('paths'), 71)
  assert.equal(get(paths, 71).result, 'solved')
  assert.deepEqual(stats('paths'), { solved: 1, assisted: 0 })
  failReads = true
  assert.equal(active('paths'), 71)
  assert.equal(get(paths, 71).result, 'solved')
  failReads = false
  failWrites = false
  assert.equal(save('paths', get(paths, 71)), true)
  assert.equal(active('paths'), 71)
})
