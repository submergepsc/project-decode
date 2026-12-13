import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  busUse, checkControl, checkDeadlock, controlSolution, deadlockSolution, packControl,
  parseControl, parseDeadlock,
} from './rules.ts'

function * permutations(values) {
  if (!values.length) yield []
  for (let i = 0; i < values.length; i++) {
    for (const remainder of permutations(values.filter((_, n) => n !== i))) yield [values[i], ...remainder]
  }
}

test('P19 accepts 24 complete safe orders across 120 permutations', () => {
  const accepted = [...permutations([...('ABCDE')])].map(order => order.join(''))
    .filter(order => checkDeadlock(order).ok)
  assert.equal(accepted.length, 24)
  assert.ok(accepted.includes('ADBCE'))
  assert.ok(accepted.includes('DAEBC'))
  assert.deepEqual(checkDeadlock(deadlockSolution), { ok: true, balance: [5, 5] })
  assert.deepEqual(checkDeadlock('B'), { ok: false, issue: 'blocked', process: 'B', need: [1, 2], balance: [1, 1] })
  assert.deepEqual(checkDeadlock('AE'), { ok: false, issue: 'blocked', process: 'E', need: [3, 2], balance: [2, 1] })
  assert.deepEqual(checkDeadlock('AD'), { ok: false, issue: 'incomplete' })
})

test('P25 accepts five startup orders per two valid wiring plans', () => {
  const accepted = []
  for (const order of permutations([...('SBHCT')])) {
    for (let wiring = 0; wiring < 32; wiring++) {
      const draft = order.map((station, index) => station + (wiring & (1 << index) ? 'R' : 'L')).join('')
      if (checkControl(draft).ok) accepted.push(draft)
    }
  }
  assert.equal(accepted.length, 10)
  assert.ok(accepted.includes(controlSolution))
  assert.ok(accepted.includes('BLSLCRHRTR'))
  for (const draft of accepted) assert.deepEqual(busUse(parseControl(draft)), { L: 3, R: 5 })
  assert.equal(packControl(parseControl(controlSolution)), controlSolution)
})

test('P25 reports independent sequence, overload, separate-bus and frame errors', () => {
  assert.deepEqual(checkControl('HRSLBLCRTR'), { ok: false, issue: 'dependency', station: 'H', first: 'S' })
  assert.deepEqual(checkControl('SRBRHRCRTR'), { ok: false, issue: 'budget', lane: 'R', needed: 8, capacity: 5 })
  assert.deepEqual(checkControl('SLBRHRCLTR'), { ok: false, issue: 'separate' })
  assert.deepEqual(checkControl('SRBLHRCLTL'), { ok: false, issue: 'relay' })
  assert.deepEqual(checkControl('SRBRHLCR'), { ok: false, issue: 'incomplete' })
})

test('unknown, duplicate, trailing or very long draft strings are rejected without throwing', () => {
  for (const draft of ['ABCDA', 'ABCDF', 'ABCDE\n', '__proto__', '{}', '\u0000', 'ＡＢＣＤＥ', 'A'.repeat(100000)]) {
    assert.equal(parseDeadlock(draft), undefined)
    assert.deepEqual(checkDeadlock(draft), { ok: false, issue: 'format' })
  }
  for (const draft of ['SLSL', 'HLHR', 'TRCRHLBXSL', 'SRBRHLCRTR\n', 'SR\n', '__proto__', '{}', 'SR'.repeat(50000)]) {
    assert.equal(parseControl(draft), undefined)
    assert.deepEqual(checkControl(draft), { ok: false, issue: 'format' })
  }
})
