import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  calibration, checkDispatch, checkDisplay, connectWire, currentLights, dispatchArchive,
  dispatchConflict, dispatchDraft, dispatchNodes, dispatchSolution, displayArchive, displayDraft,
  displayInitial, displaySolution, identifyDigit, queueDispatch, registers, segments, sevenDigit, wireIds,
} from './rules.ts'

function * permutations(list) {
  if (!list.length) yield ''
  for (let index = 0; index < list.length; index++) {
    for (const rest of permutations(list.filter((_, i) => i !== index))) yield list[index] + rest
  }
}

test('P16 accepts every legal topological order and rejects the others', () => {
  const ids = dispatchNodes.map(node => node.id)
  let accepted = 0
  for (const order of permutations(ids)) {
    const legal = dispatchNodes.every(node => node.before.every(parent => order.indexOf(parent) < order.indexOf(node.id)))
    const passed = checkDispatch(order) === true
    if (passed) accepted++
    assert.equal(passed, legal, order)
  }
  assert.ok(accepted > 1)
  assert.equal(checkDispatch(dispatchSolution), true)
  assert.equal(checkDispatch('PBSGVHC'), true)
  assert.notEqual(checkDispatch('HSPVBGC'), true)
  assert.match(dispatchArchive[0], /先稳压再起吊/)
  assert.match(dispatchArchive[1], /Stabilize before hoisting/)
})

test('P16 local queue edits preserve draft history and report the missing dependencies', () => {
  const replay = [...dispatchSolution].reduce((arr, id) => [...arr, queueDispatch(arr.at(-1), id)], [''])
  assert.deepEqual(replay, ['', 'S', 'SP', 'SPV', 'SPVB', 'SPVBH', 'SPVBHG', 'SPVBHGC'])
  assert.equal(queueDispatch('SP', 'S'), 'SP')
  assert.equal(queueDispatch('S', 'X'), 'S')
  assert.deepEqual(dispatchConflict('SPH'), { id: 'H', missing: ['V', 'B'] })
  assert.equal(dispatchConflict('SPV'), null)
  assert.notEqual(checkDispatch('SPV'), true)
  assert.notEqual(checkDispatch('SPVBGSS'), true)
  assert.equal(dispatchDraft('SPVV'), '')
  for (const invalid of ['SPVBHGC\n', 'SPVBHG😀', '<svg>', 'S'.repeat(1_000)]) {
    assert.equal(dispatchDraft(invalid), '')
    assert.notEqual(checkDispatch(invalid), true)
  }
  for (const invalid of [displaySolution + '\n', '..x....', '😀abcde', '<svg>', 'a'.repeat(1_000)]) {
    assert.equal(displayDraft(invalid), displayInitial)
    assert.notEqual(checkDisplay(invalid), true)
  }
})

test('P20 exactly one wiring passes all independently specified diagnostics', () => {
  const accepted = []
  for (const lut of permutations(segments)) {
    if (checkDisplay(lut) === true) accepted.push(lut)
  }
  assert.deepEqual(accepted, [displaySolution])
  for (const { digit, high } of calibration) {
    assert.equal(currentLights(displaySolution, high), sevenDigit[digit])
    assert.equal(identifyDigit(currentLights(displaySolution, high)), digit)
  }
  assert.equal(currentLights(displaySolution, [2, 6]), 'bc')
  assert.notEqual(checkDisplay('dbfacge'), true)
  assert.notEqual(checkDisplay('abcdefg'), true)
})

test('P20 maintains one segment per wire, preserving each replayable draft', () => {
  const before = connectWire(displayInitial, 1, 'd')
  assert.equal(before, 'd......')
  assert.equal(connectWire(before, 1, '.'), displayInitial)
  assert.equal(connectWire(before, 2, 'd'), '.d.....')
  assert.equal(connectWire(before, 8, 'c'), before)
  assert.equal(connectWire(before, 2, 'h'), before)
  assert.equal(displayDraft('aa.....'), displayInitial)
  assert.notEqual(checkDisplay(before), true)
  const byWire = wireIds.reduce((state, wire) => connectWire(state, wire, displaySolution[wire - 1]), displayInitial)
  const backwards = [...wireIds].reverse().reduce((state, wire) => connectWire(state, wire, displaySolution[wire - 1]), displayInitial)
  assert.equal(byWire, backwards)
  assert.equal(checkDisplay(backwards), true)
})

test('P20 projects the advertised final register values from live wiring', () => {
  assert.deepEqual(registers.map(row => identifyDigit(currentLights(displaySolution, row.high))), [3, 5])
  assert.deepEqual(registers.map(row => identifyDigit(currentLights(displayInitial, row.high))), [null, null])
  assert.ok(displayArchive.every(text => text.includes('L=3, R=5')))
})
