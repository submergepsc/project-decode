import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fillForcedCells } from '../src/protocol-deduction.ts'

const blank = () => Array(36).fill(null)

test('P02 fills only marks forced by the current counts, with no cascading pass', () => {
  const original = Object.freeze(blank())
  const rows = [0, 2, 2, 3, 4, 4]
  const columns = [5, 1, 2, 2, 2, 3]
  const marked = fillForcedCells(original, rows, columns)
  assert.equal(marked.ok, true)
  assert.equal(marked.count, 6)
  assert.deepEqual(marked.cells, [...Array(6).fill(0), ...Array(30).fill(null)])
  assert.ok(original.every((value) => value === null))
  const next = fillForcedCells(marked.cells, rows, columns)
  assert.equal(next.ok, true)
  assert.equal(next.count, 5)
  assert.equal(next.cells[6], 1)
})

test('P02 deduplicates compatible row and column proposals and preserves existing marks', () => {
  const original = blank()
  original[0] = 0
  const marked = fillForcedCells(original, [0, 2, 2, 3, 4, 3], [2, 0, 3, 3, 3, 3])
  assert.equal(marked.ok, true)
  assert.equal(marked.count, 10)
  assert.equal(marked.cells[0], 0)
  assert.equal(marked.cells[1], 0)
  assert.equal(marked.cells[7], 0)
})

test('P02 rejects direct and resulting conflicts without changing the draft', () => {
  const original = Object.freeze(blank())
  for (const [rows, columns] of [
    [[0, 2, 2, 2, 2, 2], [6, 1, 1, 1, 1, 0]],
    [[0, 0, 3, 3, 3, 3], [5, 2, 2, 1, 1, 1]],
  ]) {
    assert.deepEqual(fillForcedCells(original, rows, columns), { ok: false, code: 'conflict' })
    assert.deepEqual(original, blank())
  }
})

test('P02 rejects malformed values and missing array entries', () => {
  const totals = [1, 1, 1, 1, 1, 1]
  const badCell = blank()
  badCell[17] = -1
  assert.deepEqual(fillForcedCells(badCell, totals, totals), { ok: false, code: 'invalid' })
  assert.deepEqual(fillForcedCells(Array(36), totals, totals), { ok: false, code: 'invalid' })
  assert.deepEqual(fillForcedCells(blank(), totals, [7, 1, 1, 1, 1, 1]), { ok: false, code: 'invalid' })
})
