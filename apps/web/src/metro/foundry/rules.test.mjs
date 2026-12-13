import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  checkHeap, checkLine, checkStack, heapSolution, lineSolution, longestHeapRun,
  readHeap, readLine, readStack, stackSolution,
} from './rules.ts'

test('P17 supports more than one paged layout and never moves pins', () => {
  assert.equal(checkHeap(heapSolution), true)
  assert.equal(checkHeap('G;M5>4;M10>11;P0@0;P1@7;P2@5;P3@10'), true)
  const read = readHeap(heapSolution)
  assert.deepEqual(read.state.pages, [2,9,1,6])
  assert.equal(read.state.slots[3], 'SYS')
  assert.equal(read.state.slots[8], 'I/O')
  assert.equal(longestHeapRun(readHeap('').state), 1)
  assert.notEqual(checkHeap('M1>0;M6>7'), true)
})

test('P17 rejects locked movement, bank jumps, occupied slots and wrong paging', () => {
  for (const invalid of ['M3>0', 'M6>4', 'M1>3', 'P0@0', 'G;P0@1', 'G;P0@6', 'G;P1@8', 'G;P0@0;M1>0', 'G;P3@12']) {
    assert.equal(readHeap(invalid).ok, false, invalid)
    assert.notEqual(checkHeap(invalid), true)
  }
  const remapped = readHeap('G;P0@0;P0@2;U0')
  assert.deepEqual(remapped.state.pages, [null, null, null, null])
})

test('P22 rejects overcapacity, underflow, or a mismatch with next dock crate', () => {
  for (const invalid of ['L', 'R', 'I;L', 'I;I;R', 'I;I;I;I', 'I;I;L;L']) {
    assert.equal(readStack(invalid).ok, false, invalid)
  }
  assert.deepEqual(readStack('I;I;L').state, { next: 2, stack: ['A'], L: 1, R: 0 })
  assert.notEqual(checkStack('I;I;L'), true)
})

test('P22 has several valid interleavings, not one hardcoded script', () => {
  assert.equal(checkStack(stackSolution), true)
  assert.equal(checkStack('I;I;L;I;L;I;R;I;R;I;L;R'), true)
  assert.equal(checkStack('I;I;L;I;I;R;I;R;L;R;I;L'), true)
})

test('P23 caps both queues and rejects station mismatch or duplicate dispatch', () => {
  for (const invalid of ['EAF;EBF;EDF', 'EAM', 'EAF;EAF', 'EBM;EBF', 'ECM;T', 'T']) {
    assert.equal(readLine(invalid).ok, false, invalid)
  }
  assert.notEqual(checkLine('EAF;EBM;T'), true)
})

test('P23 uses the start-of-cycle dependency snapshot and FIFO', () => {
  const chain = readLine('EAF;EBF;ECM;T;T')
  assert.equal(chain.ok, true)
  assert.deepEqual(chain.state.done, ['A','B'])
  assert.deepEqual(chain.state.queues.M, ['C'])
  assert.deepEqual(chain.state.history.map(cycle => cycle.M), [undefined, undefined])
  const blocked = readLine('EDF;EAF;EBM;T')
  assert.deepEqual(blocked.state.queues.F, ['D','A'])
  assert.deepEqual(blocked.state.done, ['B'])
})

test('P23 accepts parallel lanes, early queueing, and either final station', () => {
  assert.equal(checkLine(lineSolution), true)
  const alternate = 'EAF;EDF;EBM;ECM;T;T;EEF;EFM;EGM;T;T'
  assert.equal(checkLine(alternate), true)
  assert.deepEqual(readLine(alternate).state.history, [
    { F: 'A', M: 'B' }, { F: 'D', M: 'C' }, { F: 'E', M: 'F' }, { F: undefined, M: 'G' },
  ])
  assert.equal(readLine(lineSolution + ';T').ok, false)
})

test('damaged draft text is rejected safely without side effects', () => {
  for (const blob of ['{}', ';;', 'null', '"I"', '__proto__', 'T'.repeat(4097)]) {
    for (const [read, check] of [[readHeap, checkHeap], [readStack, checkStack], [readLine, checkLine]]) {
      assert.equal(read(blob).ok, false)
      assert.notEqual(check(blob), true)
    }
  }
})
