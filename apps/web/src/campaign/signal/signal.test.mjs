import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  checkHamming, checkPipe, checkRelay, checkRgb, flipHamming, hammingChecks,
  hammingFrames, inspectRelay, parseHammingDraft, parsePipeDraft,
  parseRelayDraft, parseRgbDraft, pipeCards, pipeCases, relayEdges, rgbPixels, rgbWord,
  signalRules, targetPipe, tracePipe,
} from './rules.ts'

test('P10: locate one beacon and read its R–G–B ASCII word', () => {
  assert.equal(checkRgb('B2', 'NEX'), 'ok')
  assert.equal(checkRgb('B2', 'NXE'), 'order')
  const valid = rgbPixels.filter(pixel => checkRgb(pixel.id, rgbWord(pixel)) === 'ok')
  assert.deepEqual(valid.map(({ id }) => id), ['B2'])
  assert.deepEqual(valid[0].bytes, [78, 69, 88])
})

test('P11: three single-error frames have exactly one valid set of repairs', () => {
  assert.deepEqual(hammingFrames.map(hammingChecks), [
    [false, false, true], [true, false, false], [true, true, true],
  ])
  const accepted = []
  for (let a = 0; a <= 7; a++) {
    for (let b = 0; b <= 7; b++) {
      for (let c = 0; c <= 7; c++) {
        if (checkHamming([a,b,c])) accepted.push([a,b,c])
      }
    }
  }
  assert.deepEqual(accepted, [[3,6,0]])
  assert.equal(flipHamming('1100100', 6), '1100110')
  assert.equal(flipHamming('0100011', 7.2), null)
  assert.equal(flipHamming('1000011\n', 0), null)
  assert.equal(checkHamming([3,6,8]), false)
  assert.equal(hammingChecks('NOTBITS').every(Boolean), false)
})

test('P13: only legal directed routes to G that end EVEN are accepted', () => {
  const accepted = []
  const compare = path => {
    const last = path.at(-1)
    if (last === 'G') {
      const word = path.slice(1).map((to, i) =>
        relayEdges.find(edge => edge.from === path[i] && edge.to === to).bit)
      const valid = word.reduce((sum, bit) => sum + bit, 0) % 2 === 0
      assert.equal(checkRelay(path) === 'ok', valid)
      if (valid) accepted.push(path.join(''))
    } else {
      assert.equal(checkRelay(path), 'incomplete')
      for (const { to } of relayEdges.filter(edge => edge.from === last)) compare([...path, to])
    }
  }
  compare(['S'])
  assert.deepEqual(accepted, ['SACEG','SACFG','SBCEG','SBCFG'])
  assert.deepEqual(inspectRelay(['S','A','C','E','G']), { word: '1010', parity: 'even' })
  assert.equal(checkRelay(['S','G']), 'edge')
  assert.equal(checkRelay(['S','A','D','F','G']), 'odd')
})

test('P14: sorting, filtering, deduplication and truncation compose without mutating inputs', () => {
  const input = Object.freeze([8, -6, 2, 2, 0, 4, 1])
  const plan = Object.freeze(['positive','even','unique','ascending','first2'])
  assert.deepEqual(tracePipe(plan,input).at(-1), [2,4])
  assert.deepEqual(targetPipe([8,6,4,-2,4,0]), [4,6])
  assert.deepEqual(targetPipe([0,-2,7]), [])
  assert.deepEqual(targetPipe([8,8,9]), [8])
  assert.deepEqual(checkPipe(['first2','positive','even','unique','ascending']), { ok: false, badCase: 0 })
  assert.deepEqual(checkPipe(['positive','even','unique','descending','first2']), { ok: false, badCase: 0 })
  assert.deepEqual(checkPipe(['outside-card']), { ok: false, badCase: -1 })
})

test('P14: trimming before deduplication passes 01–05 but loses the second distinct reading on 06', () => {
  const lateUnique = ['positive', 'even', 'ascending', 'first2', 'unique']
  const earlier = pipeCases.slice(0, 5)
  assert.deepEqual(earlier.map(targetPipe), [[2, 4], [2, 4], [8], [], [2, 4]])
  for (const input of earlier) assert.deepEqual(tracePipe(lateUnique, input).at(-1), targetPipe(input))

  const repeatedMinimum = pipeCases[5]
  assert.deepEqual(tracePipe(lateUnique, repeatedMinimum).slice(-2), [[6, 6], [6]])
  assert.deepEqual(targetPipe(repeatedMinimum), [6, 10])
  assert.deepEqual(checkPipe(lateUnique), { ok: false, badCase: 5 })
  assert.match(signalRules.P14.check(lateUnique.join('|'))[1], /batch 06/)
  assert.equal(signalRules.P14.check('positive|even|ascending|unique|first2'), true)
})

test('P14: all accepted public-calibration plans independently pass a finite adversarial corpus', () => {
  const plans = []
  function walk(plan) {
    if (checkPipe(plan).ok) plans.push(plan)
    if (plan.length === 5) return
    for (const card of pipeCards) if (!plan.includes(card)) walk([...plan, card])
  }
  walk([])
  assert.equal(plans.length, 24)
  const corpus = [[]]
  const alphabet = [-4,-2,0,1,2,4,6]
  for (let length = 0; length < 4; length++) {
    for (const prior of corpus.slice().filter(row => row.length === length)) {
      for (const value of alphabet) corpus.push([...prior, value])
    }
  }
  for (const input of corpus) {
    const expected = [...new Set(input.filter(n => n > 0 && n % 2 === 0))].sort((a,b) => a-b).slice(0,2)
    for (const plan of plans) assert.deepEqual(tracePipe(plan,input).at(-1), expected)
  }
})

test('Every signal-game draft has a tested H6 witness and fails closed on invalid storage', () => {
  for (const { initial, solution, check } of Object.values(signalRules)) {
    assert.notEqual(check(initial), true)
    assert.notEqual(check('invalid ♥ draft'), true)
    assert.equal(check(solution), true)
  }
  assert.equal(parseRgbDraft('Z9|NEX'), null)
  assert.equal(parseHammingDraft('3600'), null)
  assert.equal(parseRelayDraft('SAEG'), null)
  assert.equal(parsePipeDraft('even|even'), null)
})
