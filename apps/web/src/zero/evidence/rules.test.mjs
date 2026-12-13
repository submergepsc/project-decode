import assert from 'node:assert/strict'
import { test } from 'node:test'
import { branches, checkBranch, checkEvidence, encodeEvidence, evidenceInitial, evidenceSolution, hex, parseEvidence, pristine } from './rules.ts'

const correct = { A: 'A9', B: 'B8', C: 'C2', D: 'D7' }
const candidates = { A: ['A7', 'A2', 'A9', 'A4'], B: ['B1', 'B8', 'B4', 'B6'], C: ['C6', 'C2', 'C7', 'C3'], D: ['D2', 'D6', 'D4', 'D7'] }

test('each evidence branch works alone and has exactly one valid record', () => {
  for (const [i, branch] of branches.entries()) {
    const valid = candidates[branch].filter(id => checkBranch(branch, id).ok)
    assert.deepEqual(valid, [correct[branch]])
    assert.deepEqual(checkBranch(branch, valid[0]), { ok: true, nibble: '593C'[i] })
    assert.deepEqual(checkBranch(branch, undefined), { ok: false, issue: 'empty' })
  }
})

test('branch checks distinguish ordering, resources, clock, and pulse evidence', () => {
  for (const [branch, pick, issue] of [
    ['A', 'A7', 'order'], ['A', 'A2', 'xor'], ['A', 'A4', 'sum'],
    ['B', 'B1', 'power'], ['B', 'B4', 'order'], ['B', 'B6', 'power'],
    ['C', 'C6', 'clock'], ['C', 'C7', 'source'], ['C', 'C3', 'version'],
    ['D', 'D2', 'pulse'], ['D', 'D6', 'cost'],
  ]) assert.deepEqual(checkBranch(branch, pick), { ok: false, issue })
})

function * plans(remaining) {
  if (!remaining.length) yield []
  for (const value of remaining) for (const tail of plans(remaining.filter(other => other !== value))) yield [value, ...tail]
}

test('all 384 sequence/signature combinations accept exactly three coherent frames', () => {
  const verified = []
  for (const order of plans(branches)) for (const signature of hex) {
    const draft = encodeEvidence({ tab: 'F', picks: correct, checked: 15, order, signature })
    const result = checkEvidence(draft)
    if (result.ok) verified.push(order.join('') + '=' + result.frame)
  }
  assert.deepEqual(verified.sort(), ['BCAD=935C:F', 'CABD=359C:3', 'CBAD=395C:B'])
  assert.deepEqual(checkEvidence(evidenceSolution), { ok: true, frame: '359C:3' })
})

test('typed seals cannot substitute for evidence, and malformed drafts remain rejected', () => {
  const plan = parseEvidence(evidenceSolution)
  assert.deepEqual(parseEvidence(evidenceInitial), pristine)
  assert.equal(checkEvidence(encodeEvidence({ ...plan, checked: 14 })).issue, 'seals')
  assert.equal(checkEvidence(encodeEvidence({ ...plan, picks: { ...correct, D: 'D2' } })).issue, 'seals')
  assert.equal(checkEvidence(encodeEvidence({ ...plan, order: ['A', 'C', 'B', 'D'] })).issue, 'dependencies')
  assert.equal(checkEvidence(encodeEvidence({ ...plan, signature: 'B' })).issue, 'signature')
  for (const draft of ['F|A9|B8|C2|D7|f|CABB|3', 'F|A9|B8|C2|D7|f|CABD|3\n', '__proto__', 'x'.repeat(100000)]) {
    assert.equal(parseEvidence(draft), undefined)
    assert.deepEqual(checkEvidence(draft), { ok: false, issue: 'format' })
  }
})
