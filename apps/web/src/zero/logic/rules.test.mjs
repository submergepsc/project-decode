import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  checkFactory, checkTunnel, factorySolution, factoryTarget, readFactory,
  readTunnel, tunnelEdges, tunnelLayers, tunnelSolution,
} from './rules.ts'

test('P38 accepts both an eight-energy witness and a nonminimum ten-energy witness', () => {
  const other = 'BU;BV;BV;V;AV;AU;V;AV;U;U;V;V'
  for (const [draft, energy] of [[factorySolution, 8], [other, 10]]) {
    const result = readFactory(draft)
    assert.equal(result.ok, true)
    assert.equal(result.value.spent, energy)
    assert.deepEqual(result.value.output.map(packet => packet.value), factoryTarget)
    assert.equal(checkFactory(draft), true)
  }
})

test('P38 enforces both source FIFO and buffer FIFO without assuming one schedule', () => {
  const result = readFactory('BU;AU;AV;V;U;U')
  assert.equal(result.ok, true)
  assert.deepEqual(result.value.output.map(packet => packet.id), ['A2', 'B1', 'A1'])
  assert.deepEqual(result.value.output.map(packet => packet.value), [5, 6, 4])
  assert.notEqual(checkFactory('AU;U;AU;U;AU;U;BU;U;BU;U;BU;U'), true)
  assert.notEqual(checkFactory(''), true)
})

test('P38 rejects buffer overflow, an empty queue, extra feed and over-budget routes', () => {
  for (const invalid of ['U', 'V', 'AU;AU;BU', 'AU;U;AU;U;AU;U;AU',
    'AV;V;AV;V;BV;V;BV;V;BV;V;AV']) {
    assert.equal(readFactory(invalid).ok, false, invalid)
    assert.notEqual(checkFactory(invalid), true)
  }
})

test('P39 checks the low bit before update and accepts alternate legitimate rooms', () => {
  assert.equal(readTunnel('QAW').ok, false)
  assert.equal(readTunnel('QNW').value.register, 1)
  assert.deepEqual(readTunnel(tunnelSolution).value.registerTrail, [3,1,4,1,2,6,1,6,3])
  assert.equal(readTunnel(tunnelSolution).value.word, '()(())()')
  assert.equal(readTunnel(tunnelSolution).value.badges, 'ABABAAAB')
  assert.equal(checkTunnel(tunnelSolution), true)
  assert.equal(checkTunnel('QADLVHJE'), true)
  assert.equal(checkTunnel('QNDLPRFE'), true)
})

test('P39 independently rejects a graph jump, bad syntax, an incorrect badge trail, and a wrong register', () => {
  assert.equal(readTunnel('QWW').ok, false)
  const result = readTunnel('QADLPRJE')
  assert.equal(result.ok, true)
  assert.equal(result.value.register, 6)
  assert.equal(result.value.badged, 3)
  assert.equal(result.value.depth, 0)
  assert.notEqual(checkTunnel('QADLPRJE'), true)
  assert.notEqual(checkTunnel('QADCVRFE'), true)
  assert.equal(readTunnel('KNDLVHFE').value.badged, 2)
  assert.notEqual(checkTunnel('KNDLVHFE'), true)
  assert.notEqual(checkTunnel('QNWLVHF'), true)
})

test('P39 independent exhaustive replay confirms every valid route and each layer connection', () => {
  const levels = Object.fromEntries(tunnelLayers.flatMap((floor, level) => floor.map(room => [room,level])))
  const expected = []
  function enumerate(room, path, bracketWord, badges, reg) {
    if (room === 'E') {
      const resolved = bracketWord.replaceAll('()', '').replaceAll('()', '').replaceAll('()', '').replaceAll('()', '')
      if (resolved === '' && bracketWord.includes('((') && !badges.includes('BB') &&
          badges.split('B').length === 4 && badges.at(-1) === 'B' && reg === 3n) expected.push(path)
      else assert.notEqual(checkTunnel(path), true)
    }
    for (const [to, paren, badge, op, argument, lock] of tunnelEdges[room]) {
      assert.equal(levels[to], levels[room] + 1)
      if (lock !== undefined && (reg & 1n) !== BigInt(lock)) continue
      const arg = BigInt(argument)
      enumerate(to, path + to, bracketWord + paren, badges + badge, op === '+' ? (reg + arg) & 7n : reg ^ arg)
    }
  }
  enumerate('S', '', '', '', 3n)
  assert.deepEqual(expected.sort(), ['QADLVHJE','QNDLPRFE','QNWLVHFE'])
  for (const path of expected) assert.equal(checkTunnel(path), true)
})

test('arbitrary storage text is rejected by both restricted action grammars', () => {
  for (const malformed of ['{}','Q!',';;','null','open()', 'AU\n', 'Z'.repeat(100)]) {
    assert.equal(readFactory(malformed).ok, false)
    assert.equal(readTunnel(malformed).ok, false)
    assert.notEqual(checkFactory(malformed), true)
    assert.notEqual(checkTunnel(malformed), true)
  }
})
