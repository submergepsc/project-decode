import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createEventBus } from '@decode/core'

test('events are scoped to the bus and key and preserve subscription order', () => {
  const a = createEventBus()
  const b = createEventBus()
  const seen = []
  a.on('scene:enter', ({ sceneId }) => seen.push(sceneId))
  a.on('scene:enter', () => seen.push('second'))
  a.on('archive:granted', () => seen.push('archive'))
  b.on('scene:enter', () => seen.push('other'))
  a.emit('scene:enter', { sceneId: 'R01' })
  assert.deepEqual(seen, ['R01', 'second'])
})

test('duplicate callbacks have independent, idempotent unsubscribe handles', () => {
  const bus = createEventBus()
  let count = 0
  const listener = () => count++
  const emit = () => bus.emit('scene:enter', { sceneId: 'R01' })
  const offA = bus.on('scene:enter', listener)
  const offB = bus.on('scene:enter', listener)
  emit()
  assert.equal(count, 2)
  offA()
  offA()
  emit()
  assert.equal(count, 3)
  offB()
  emit()
  assert.equal(count, 3)
  bus.on('scene:enter', listener)
  offB()
  emit()
  assert.equal(count, 4)
})

test('removal during dispatch is immediate; additions wait until the next emit', () => {
  const bus = createEventBus()
  const seen = []
  const offFirst = bus.on('tick', () => {
    seen.push('first')
    offFirst()
    offLater()
    bus.on('tick', () => seen.push('new'))
  })
  const offLater = bus.on('tick', () => seen.push('removed'))
  bus.emit('tick', 1)
  assert.deepEqual(seen, ['first'])
  bus.emit('tick', 2)
  assert.deepEqual(seen, ['first', 'new'])
})

test('one failed notification does not prevent the other subscribers from running', () => {
  const bus = createEventBus()
  const error = new Error('listener')
  let received = false
  bus.on('tick', () => { throw error })
  bus.on('tick', () => { received = true })
  assert.throws(() => bus.emit('tick', 1), failure =>
    failure instanceof AggregateError && failure.errors[0] === error)
  assert.equal(received, true)
})

test('custom event keys do not collide with object properties', () => {
  const bus = createEventBus()
  const seen = []
  for (const key of ['constructor', '__proto__']) {
    const off = bus.on(key, value => seen.push(value))
    bus.emit(key, key)
    off()
    bus.emit(key, 'unexpected')
  }
  assert.deepEqual(seen, ['constructor', '__proto__'])
})
