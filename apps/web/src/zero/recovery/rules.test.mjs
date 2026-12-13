import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  archiveOptions, checkRecovery, computeChecksum, enqueueStation, firstConflict, parseRecovery, recoveryArchive,
  recoveryDraft, recoveryInitial, recoverySeal, recoverySolution, recoveryTrace, removeStation, selectArchive,
  serializeRecovery, stations, turnSeal,
} from './rules.ts'

function * orders(ids) {
  if (!ids.length) yield ''
  for (const id of ids) for (const tail of orders(ids.filter(other => other !== id))) yield id + tail
}

test('P36 accepts all and only topologically valid chains with matching archives and checksum', () => {
  const passing = []
  for (const order of orders(stations.map(station => station.id))) {
    const legal = stations.every(station => station.before.every(id => order.indexOf(id) < order.indexOf(station.id)))
    const accepted = checkRecovery('ABC|' + order + '|33') === true
    assert.equal(accepted, legal, order)
    if (accepted) passing.push(order)
  }
  assert.ok(passing.includes('ISHTVRC'))
  assert.ok(passing.includes('ITVSHRC'))
  assert.ok(passing.length > 1)
  assert.deepEqual(firstConflict('ISHVR'), { device: 'V', missing: ['T'] })
})

test('P36 corroborates full archived fields even where a false record has the same checksum', () => {
  const accepted = []
  for (const a of archiveOptions[0]) for (const b of archiveOptions[1]) for (const c of archiveOptions[2]) {
    const evidence = a.id + b.id + c.id
    const checksum = String(computeChecksum(evidence))
    if (checkRecovery(evidence + '|ISHTVRC|' + checksum) === true) accepted.push(evidence)
  }
  assert.deepEqual(accepted, ['ABC'])
  for (const evidence of ['DBC', 'AHC', 'AEC', 'ABI']) {
    assert.equal(computeChecksum(evidence), 33)
    assert.notEqual(checkRecovery(evidence + '|ISHTVRC|33'), true)
  }
  assert.equal(computeChecksum('...'), null)
})

test('P36 requires the correctly computed seal and stable final archive text', () => {
  assert.equal(checkRecovery(recoverySolution), true)
  const seals = Array.from({ length: 100 }, (_, value) => String(value).padStart(2, '0'))
  assert.deepEqual(seals.filter(seal => checkRecovery('ABC|ISHTVRC|' + seal) === true), ['33'])
  assert.equal(recoverySeal, 'ZERO-OK / Σ33')
  assert.ok(recoveryArchive.every(line => line.includes(recoverySeal) && line.includes('NULL EVENT')))
  assert.deepEqual(recoveryTrace(), { registered: '19:42:22', corrected: '19:42:08', rawEdition: 'G5', correctEdition: 'G4' })
})

test('P36 keeps every evidence mark, queued station and dial in the replayable draft', () => {
  const first = selectArchive(recoveryInitial, 'r01', 'A')
  assert.equal(first, 'A..||00')
  let raw = selectArchive(selectArchive(first, 'r02', 'B'), 'r03', 'C')
  for (const node of 'ISHTVRC') raw = enqueueStation(raw, node)
  assert.equal(enqueueStation(raw, 'I'), raw)
  assert.equal(removeStation(raw), 'ABC|ISHTVR|00')
  assert.equal(removeStation(raw, true), 'ABC||00')
  for (let i = 0; i < 3; i++) raw = turnSeal(turnSeal(raw, 'tens', 1), 'ones', 1)
  assert.equal(raw, recoverySolution)
  assert.equal(serializeRecovery(recoveryDraft(raw)), recoverySolution)
  assert.equal(turnSeal(first, 'tens', -1), 'A..||90')
  assert.equal(first, 'A..||00')
})

test('P36 malformed, mismatched and incomplete drafts do not clear', () => {
  const bad = ['ABC|ISHTVRC|33\n', '+++||00', 'BAA||00', 'ABC|IX|00', 'ABC|II|00', 
    'ABC||💥', 'ABC||3', 'ABC|||00', 'A'.repeat(1001)]
  for (const raw of bad) {
    assert.equal(parseRecovery(raw), undefined, raw)
    assert.equal(serializeRecovery(recoveryDraft(raw)), recoveryInitial)
    assert.notEqual(checkRecovery(raw), true)
  }
  assert.notEqual(checkRecovery('ABC||33'), true)
  assert.notEqual(checkRecovery('...|ISHTVRC|33'), true)
})
