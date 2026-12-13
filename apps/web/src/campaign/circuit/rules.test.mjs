import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  cacheAccesses, cacheDraft, cacheInitial, cacheSolution, checkCache,
  checkKnight, checkMemory, checkSudoku, knightInitial, knightIssue, knightPath,
  knightSolution, longestRun, memoryInitial, memorySlots, memorySolution,
  moveBlock, readMemory, simulateCache, sudokuDraft, sudokuInitial, sudokuSolution,
} from './rules.ts'

test('P05 checks the entire board, fixed readings, and both XOR sensors', () => {
  assert.equal(checkSudoku(sudokuSolution), true)
  for (const invalid of [sudokuInitial, '0123230120323210', '1023230101323210', '0123230110322210', '']) {
    assert.notEqual(checkSudoku(invalid), true)
  }
  assert.equal(sudokuDraft('####'), sudokuInitial)
})

test('P05 fixed board and XOR constraint independently enumerate exactly one solution', () => {
  const stack = [[]]
  const accepted = []
  while (stack.length) {
    const cells = stack.pop()
    const k = cells.length
    if (k === 16) {
      const an = cells[6]
      const bn = cells[8]
      if (Math.floor(an / 2) === Math.floor(bn / 2) && an % 2 !== bn % 2) accepted.push(cells.join(''))
      continue
    }
    const area = n => Math.floor(n / 8) * 2 + Math.floor(n % 4 / 2)
    for (let value = 0; value < 4; value++) {
      if (sudokuInitial[k] !== '.' && +sudokuInitial[k] !== value) continue
      const repeats = cells.some((other, i) => value === other &&
        (k % 4 === i % 4 || Math.floor(k / 4) === Math.floor(i / 4) || area(k) === area(i)))
      if (!repeats) stack.push([...cells, value])
    }
  }
  assert.deepEqual(accepted, [sudokuSolution])
})

test('P06 accepts multiple relocation logs that really free contiguous space', () => {
  assert.equal(checkMemory(memorySolution), true)
  assert.equal(checkMemory('B:4;C:6'), true)
  assert.equal(checkMemory('B:11;A:6'), true)
  assert.notEqual(checkMemory(memoryInitial), true)
  assert.notEqual(checkMemory('B:1'), true)
  const valid = readMemory(memorySolution)
  assert.equal(valid.ok, true)
  assert.equal(longestRun(valid.slots), 4)
  assert.deepEqual(valid.slots.slice(8), [null, null, null, null])
})

test('P06 invalid operations do not mutate the heap or move pinned blocks', () => {
  const slots = Object.freeze(memorySlots(memoryInitial))
  for (const invalid of ['SYS:1', 'I/O:4', 'A:4', 'A:11', 'B:-1', 'B:07', 'B:7', 'B:1;C:8', 'Q:1']) {
    assert.equal(readMemory(invalid).ok, false, invalid)
  }
  assert.equal(moveBlock(slots, 'B', 1.5).ok, false)
  assert.equal(memorySlots('corrupt')[5].id, 'I/O')
  assert.equal(slots[7].id, 'B')
  assert.equal(slots[1], null)
  assert.equal(moveBlock(slots, 'B', 1).slots[1].id, 'B')
})

test('P07 evicts the least recently touched page and updates recency even on a hit', () => {
  assert.deepEqual(simulateCache(['A', 'B', 'A', 'C'], 2), { hits: '0010', order: ['A', 'C'] })
  assert.deepEqual(simulateCache(cacheAccesses, 2), { hits: '00100101', order: ['D', 'C'] })
  assert.equal(checkCache(cacheSolution), true)
  for (const invalid of [cacheInitial, '00100101|CD', '00100101|DD', '00100100|DC', 'invalid']) {
    assert.notEqual(checkCache(invalid), true)
  }
  assert.deepEqual(cacheDraft('invalid'), ['........', '..'])
})

test('P09 permits both complete four-jump routes but not invalid jumps, revisits or skipped relays', () => {
  assert.equal(checkKnight(knightSolution), true)
  assert.equal(checkKnight('0,7,16,13,24'), true)
  for (const invalid of [knightInitial, '0,6', '0,7,4,7,24', '0,7,10,17,24', '0,11,2,13,24', '0,7,4,13', '0,7,4,13,25', '0,7,4,13,24,17']) {
    assert.notEqual(checkKnight(invalid), true, invalid)
  }
  assert.equal(knightIssue([0], 7), null)
  assert.notEqual(knightIssue([0], 6), null)
  assert.notEqual(knightIssue([0, 7], 7), null)
  assert.deepEqual(knightPath('corrupt'), [0])
})
