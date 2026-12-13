import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  auditSolution, baseline, checkAudit, checkLedger, clockModes, encodeAudit, ledgerSolution, logs,
  parseAudit, parseLedger, sampleSlots, shifted, signature,
} from './rules.ts'

test('the probe’s pending value never becomes public unless committed', () => {
  const staging = checkLedger('ax|aw')
  assert.equal(staging.board.probeDraft, 9)
  assert.equal(staging.board.x, 2)
  const rollback = checkLedger('ax|aw|ar')
  assert.equal(rollback.board.probeDraft, null)
  assert.equal(rollback.board.lockX, null)
  assert.equal(rollback.board.x, 2)
  const mistakenCommit = checkLedger('ax|aw|ac')
  assert.equal(mistakenCommit.issue, 'wrongOutcome')
  assert.equal(mistakenCommit.board.x, 9)
})

function * permutations(values) {
  if (!values.length) yield []
  for (let i = 0; i < values.length; i++) {
    for (const others of permutations(values.filter((_, j) => j !== i))) yield [values[i], ...others]
  }
}

test('five legal full interleavings preserve the same committed snapshot', () => {
  const choices = [...permutations(['ax', 'aw', 'ar', 'by', 'bx', 'br', 'bc'])]
  const verified = choices.map(plan => plan.join('|')).filter(draft => checkLedger(draft).ok)
  assert.equal(choices.length, 5040)
  assert.equal(verified.length, 5)
  assert.ok(verified.includes(ledgerSolution))
  assert.ok(verified.includes('by|ax|aw|ar|bx|br|bc'))
  for (const plan of verified) {
    assert.deepEqual(checkLedger(plan), {
      ok: true, board: { ...baseline, x: 7, probeEnd: 'rollback', repairEnd: 'commit' },
    })
  }
})

test('conflicting locks, premature commitment and rollback are explained without mutation', () => {
  assert.equal(checkLedger('ax|by|bx').issue, 'locked')
  assert.equal(checkLedger('by|bx').issue, 'journal')
  assert.equal(checkLedger('ax|aw|ar|bx|br').issue, 'read')
  assert.equal(checkLedger('ax|aw|ar|by|bx|bc').issue, 'write')
  assert.equal(checkLedger('ax|aw|ar|by|bx|br|bk').issue, 'wrongOutcome')
  assert.deepEqual(baseline, {
    x: 2, y: 5, lockX: null, lockY: null, probeDraft: null, repairDraft: null, probeEnd: null, repairEnd: null,
  })
})

test('audit has one valid record; selecting range anchors is order independent', () => {
  const matches = []
  for (const clock of clockModes) for (const min of sampleSlots) for (const max of sampleSlots) {
    if (min === max) continue
    for (const { id } of logs) {
      const draft = encodeAudit({ clock, samples: [min, max], record: id })
      if (checkAudit(draft).ok) matches.push(draft)
    }
  }
  assert.deepEqual(matches, [auditSolution, '-14|30|RL-61'])
  assert.deepEqual(signature([0, 3]), { mean: 9, range: 7 })
  assert.equal(shifted('19:42:22', -14), '19:42:08')
  assert.equal(shifted('00:00:02', -14), '23:59:48')
})

test('audit independently detects clock, range, route, time, version and telemetry errors', () => {
  const cases = [
    ['+14|03|RL-61', 'clock'], ['-14|23|RL-61', 'range'], ['-14|03|RL-38', 'route'],
    ['-14|03|RL-42', 'route'], ['-14|03|RL-75', 'time'], ['-14|03|RL-05', 'version'],
    ['-14|03|RL-17', 'statistics'], ['-14|03|RL-10', 'statistics'], ['-14|0|RL-61', 'incomplete'],
  ]
  for (const [draft, issue] of cases) assert.deepEqual(checkAudit(draft), { ok: false, issue })
})

test('malformed drafts safely fail without changing the initial sandbox', () => {
  for (const bad of ['aw|aw', 'aw\n', 'bx|xx', '[]', '__proto__', 'a'.repeat(100000)]) {
    assert.equal(parseLedger(bad), undefined)
    assert.deepEqual(checkLedger(bad).board, baseline)
    assert.equal(checkLedger(bad).issue, 'format')
  }
  for (const bad of ['-14|00|RL-61', '-14|03|RL-61\n', 'x|03|RL-61', '[-1]', '__proto__', 'a'.repeat(100000)]) {
    assert.equal(parseAudit(bad), undefined)
    assert.deepEqual(checkAudit(bad), { ok: false, issue: 'format' })
  }
})
