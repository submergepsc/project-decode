import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  downstream, energyWires, gridRules, readRoute, readRotation, readSwitch,
  rotateTiles, rotationStart, switchNodes, switchWires,
} from './rules.ts'

test('P18 travels only downstream through overlapping branches', () => {
  assert.deepEqual([...downstream('C')].sort(), ['C','E','G'])
  assert.deepEqual([...downstream('B')].sort(), ['B','D','F','G','H'])
  assert.equal(readSwitch('C1').color, '00101010')
  assert.equal(readSwitch('A1B1C0').color, '11010101')
  assert.equal(readSwitch('B1C0A1').color, '11111111')
})

test('P18 accepts every legal shot permutation that produces the target', () => {
  const reach = Object.fromEntries(switchNodes.map(node => [node, [node]]))
  for (let pass = 0; pass < 8; pass++) {
    for (const [from, to] of switchWires) {
      reach[from] = [...new Set([...reach[from], ...reach[to]])]
    }
  }
  const accepted = []
  function tryDraft(draft, target) {
    const expected = target === '11010101'
    assert.equal(gridRules.P18.check(draft) === true, expected)
    if (expected) accepted.push(draft)
    if (draft.length === 6) return
    for (const node of switchNodes) for (const bit of ['0','1']) {
      const next = switchNodes.map((item,i) => reach[node].includes(item) ? bit : target[i]).join('')
      tryDraft(draft + node + bit, next)
    }
  }
  tryDraft('', '00000000')
  assert.deepEqual(accepted, ['A1B1C0','B1A1C0'])
})

test('P21 accepts all directed in-budget routes that visit a relay, not just the suggested path', () => {
  const accepted = []
  function tryRoute(draft, cost) {
    const head = draft.at(-1)
    const expected = head === 'G' && cost <= 9 && /[CE]/.test(draft)
    assert.equal(gridRules.P21.check(draft) === true, expected)
    assert.equal(readRoute(draft).cost, cost)
    if (expected) accepted.push(draft)
    for (const [from,to,price] of energyWires) {
      if (from === head) tryRoute(draft + to,cost + price)
    }
  }
  tryRoute('S',0)
  assert.deepEqual(accepted, ['SACFG','SADEFG','SBEFG'])
  assert.equal(readRoute('SADFG').cost, 8)
  assert.match(gridRules.P21.check('SADFG')[1], /relay/)
  assert.match(gridRules.P21.check('SACG')[1], /9 EU limit/)
  assert.equal(readRoute('SFG'), null)
})

test('P24 quarter-turns compose, preserve tiles, and can be undone in any region', () => {
  const board = '123456789'
  assert.equal(rotateTiles(board, 'a', true), '413526789')
  assert.equal(rotateTiles(board, 'a', false), '253146789')
  for (const square of ['a','b','c','d']) {
    const once = rotateTiles(rotationStart,square,true)
    assert.equal([...once].sort().join(''), board)
    assert.equal(rotateTiles(once,square,false), rotationStart)
    assert.equal(rotateTiles(rotationStart,square,false), readRotation(square.repeat(3)))
  }
  assert.equal(readRotation('C')[6], '7')
  assert.equal(readRotation('CBDA'), board)
  assert.equal(gridRules.P24.check('aACBDA'),true)
  assert.equal(gridRules.P24.check('ccccCBDA'),true)
  assert.notEqual(gridRules.P24.check('CBCDA'),true)
})

test('Every H6 witness succeeds and malformed drafts fail safely', () => {
  for (const { initial,solution,check } of Object.values(gridRules)) {
    assert.equal(check(solution),true)
    assert.notEqual(check(initial),true)
    for (const bad of ['invalid page draft', '{}', '🔥', 'a'.repeat(129), '<button>', solution + '\n']) {
      assert.notEqual(check(bad),true)
    }
  }
  assert.equal(readSwitch('A1B1C0D0'),null)
  assert.equal(readRoute('SSACFG'),null)
  assert.equal(readRotation('CBDE'),null)
})
