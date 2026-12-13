import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  archiveRows, banks, channels, checkArchive, checkGate, checkRecovery, checkStoryDraft,
  devices, directions, initialDrafts, maintenance, packets, reconstruct, solutionDrafts, storyIds,
} from './rules.ts'

function * permutations(values) {
  if (values.length === 0) yield []
  for (let i = 0; i < values.length; i++) {
    for (const remainder of permutations([...values.slice(0, i), ...values.slice(i + 1)])) {
      yield [values[i], ...remainder]
    }
  }
}

test('P04 verifies every switch setting; both fixture solutions grant the same record', () => {
  const fixture = JSON.parse(readFileSync(new URL('../../../../../fixtures/P04.json', import.meta.url), 'utf8'))
  const accepted = []
  for (let i = 0; i < 8; i++) {
    const bits = i.toString(2).padStart(3, '0')
    const checked = checkGate(Array.from(bits, Number))
    if (checked.ok) {
      assert.equal(checked.value, '11')
      accepted.push(bits)
    }
  }
  assert.deepEqual(accepted, fixture.expected)
  for (const bad of fixture.rejected) assert.equal(checkStoryDraft('P04', bad).ok, false)
})

test('P08 accepts only the contiguous order out of every fragment permutation', () => {
  const orders = [...permutations(packets.map(packet => packet.id))]
  assert.equal(orders.length, 120)
  const accepted = orders.filter(order => reconstruct(order).ok)
  const correct = ['K-76', 'K-35', 'K-63', 'K-42', 'K-19']
  assert.deepEqual(accepted, [correct])
  assert.deepEqual(reconstruct(correct), { ok: true, value: { frame: 'RLY:7H2K/04', payload: '7H2K' } })
  assert.deepEqual(reconstruct([correct[0]]), { ok: false, issue: 'incomplete' })
  assert.deepEqual(reconstruct(Array(5).fill(correct[0])), { ok: false, issue: 'packet' })
  assert.deepEqual(reconstruct(['K-35', 'K-76', ...correct.slice(2)]), { ok: false, issue: 'sequence' })
})

test('P12 links the unique rows, with an inclusive start and exclusive end', () => {
  const accepted = []
  for (const a of devices) for (const b of maintenance) for (const c of archiveRows) {
    const rows = [a.id, b.id, c.id]
    if (checkArchive(rows).ok) accepted.push(rows)
  }
  assert.deepEqual(accepted, [['RX-04', 'M-35', 'A-19']])
  assert.deepEqual(checkArchive(accepted[0]), { ok: true, value: { index: 'A-19', slots: [3, 1, 4, 2] } })
  assert.deepEqual(checkArchive(['RX-04', 'M-26', 'A-11']), { ok: false, issue: 'window' })
  assert.deepEqual(checkArchive(['RX-04', 'M-18', 'A-03']), { ok: false, issue: 'device' })
  assert.deepEqual(checkArchive(['RX-04', 'M-35', 'A-23']), { ok: false, issue: 'index' })
})

test('P15 validates channel, bank, direction, and indexed order independently', () => {
  const accepted = []
  const orders = [...permutations([1, 2, 3, 4])]
  for (const channel of channels) for (const bank of banks) for (const direction of directions) for (const picks of orders) {
    const candidate = { channel, bank, direction, picks }
    if (checkRecovery(candidate).ok) accepted.push(candidate)
  }
  const correct = { channel: 'R01-ENTRY', bank: '11', direction: 'forward', picks: [3, 1, 4, 2] }
  assert.deepEqual(accepted, [correct])
  assert.deepEqual(checkRecovery(correct), { ok: true, value: '27KH' })
  assert.deepEqual(checkRecovery({ ...correct, channel: 'R02-ENTRY' }), { ok: false, issue: 'entry' })
  assert.deepEqual(checkRecovery({ ...correct, bank: '10' }), { ok: false, issue: 'bank' })
  assert.deepEqual(checkRecovery({ ...correct, direction: 'reverse' }), { ok: false, issue: 'direction' })
  assert.deepEqual(checkRecovery({ ...correct, picks: [3, 1, 1, 2] }), { ok: false, issue: 'restore' })
})

test('H6 drafts pass the same validator; initial and corrupt resume drafts do not pass', () => {
  for (const id of storyIds) {
    assert.equal(checkStoryDraft(id, initialDrafts[id]).ok, false)
    assert.equal(checkStoryDraft(id, solutionDrafts[id]).ok, true)
    for (const raw of ['[null, {}, 0]', '__proto__', '999999', '*'.repeat(200000)]) {
      assert.equal(checkStoryDraft(id, raw).ok, false)
    }
  }
})
