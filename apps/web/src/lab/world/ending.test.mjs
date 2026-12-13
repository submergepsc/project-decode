import assert from 'node:assert/strict'
import { test } from 'node:test'
import { optionalTrace } from './ending.ts'

test('three required instruments are enough to complete the lab', () => {
  assert.deepEqual(optionalTrace(3, 0), { count: 0, ending: 'baseline' })
  assert.deepEqual(optionalTrace(1, 2), optionalTrace(3, 0))
})

test('additional verified stations add evidence without changing the main result', () => {
  assert.deepEqual(optionalTrace(2, 2), { count: 1, ending: 'corroborated' })
  assert.deepEqual(optionalTrace(9, 0), { count: 6, ending: 'corroborated' })
  assert.deepEqual(optionalTrace(7, 3), { count: 7, ending: 'complete' })
})
