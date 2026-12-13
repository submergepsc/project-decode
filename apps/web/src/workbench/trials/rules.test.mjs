import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkTrial, trials } from './index.ts'
import { connect, parseGraph, runGraph } from '../graph/index.ts'

const named = id => trials.find(trial => trial.id === id)
const wire = (fromNode, toNode, toPort = 'in') => ({ fromNode, fromPort: 'out', toNode, toPort })
const terminal = (id, type, param = '') => ({ id, type, param, x: 0, y: 0 })

test('all twelve trial cases run the reference graphs and reject incomplete starters', () => {
  assert.equal(trials.length, 3)
  let cases = 0
  for (const trial of trials) {
    assert.equal(trial.hints.length, 6)
    assert.ok(trial.hints.every(([zh, en]) => zh && en))
    assert.deepEqual(checkTrial(trial.solution, trial), { ok: true, value: trial.cases.length })
    assert.equal(checkTrial(trial.start, trial).ok, false)
    for (const sample of trial.cases) {
      const result = runGraph(trial.solution, sample.feeds)
      assert.equal(result.ok, true)
      assert.deepEqual(result.value.outputs, sample.expected)
      cases++
    }
  }
  assert.equal(cases, 12)
})

test('a non-reference topology with equal output remains valid', () => {
  const intake = named('t1')
  const alternate = structuredClone(intake.solution)
  alternate.nodes.push(terminal('n5', 'reverse'), terminal('n6', 'reverse'))
  alternate.edges = alternate.edges.filter(link => link.fromNode !== 'n2')
  alternate.edges.push(wire('n2', 'n5'), wire('n5', 'n6'), wire('n6', 'n3'))
  assert.notDeepEqual(alternate, intake.solution)
  assert.deepEqual(checkTrial(alternate, intake), { ok: true, value: 4 })
})

test('partial starters import cleanly and every missing link can be added through connect', () => {
  for (const trial of trials) {
    const imported = parseGraph(JSON.stringify(trial.start))
    assert.equal(imported.ok, true)
    let work = imported.value
    const todo = trial.solution.edges.filter(link =>
      !trial.start.edges.some(existing => JSON.stringify(existing) === JSON.stringify(link)))
    assert.ok(todo.length > 0)
    for (const link of todo) {
      const next = connect(work, link)
      assert.equal(next.ok, true)
      work = next.value
    }
    assert.deepEqual(checkTrial(work, trial), { ok: true, value: 4 })
  }
})

test('passing the public beacon alone cannot pass the trial', () => {
  const intake = named('t1')
  const truncated = structuredClone(intake.solution)
  truncated.nodes.push(terminal('n5', 'slice', '0:3'))
  truncated.edges = truncated.edges.filter(link => link.fromNode !== 'n1')
  truncated.edges.push(wire('n1', 'n5'), wire('n5', 'n2'))
  const publicRun = runGraph(truncated, intake.cases[0].feeds)
  assert.equal(publicRun.ok, true)
  assert.deepEqual(publicRun.value.outputs, ['CBA'])
  assert.equal(checkTrial(truncated, intake).ok, false)
})

test('merge side inversion and wrong fork output order both fail by actual value', () => {
  const merge = named('t2')
  const flipped = structuredClone(merge.solution)
  flipped.edges = flipped.edges.map(link => link.toNode !== 'n5' ? link : { ...link, toPort: link.toPort === 'a' ? 'b' : 'a' })
  assert.equal(checkTrial(flipped, merge).code, 'TRIAL_OUTPUT')
  const fork = named('t3')
  const reversed = structuredClone(fork.solution)
  reversed.outputs.reverse()
  assert.equal(checkTrial(reversed, fork).code, 'TRIAL_OUTPUT')
})

test('masks and checksum wrap at bytes while preserving branch independence', () => {
  const fork = named('t3')
  const incorrectlyShared = structuredClone(fork.solution)
  incorrectlyShared.edges = incorrectlyShared.edges.filter(link => link.toNode !== 'n4')
  incorrectlyShared.edges.push(wire('n3', 'n4'))
  assert.equal(checkTrial(incorrectlyShared, fork).code, 'TRIAL_OUTPUT')
  assert.deepEqual(runGraph(fork.solution, { n1: '0,255,2', n2: '0' }).value.outputs, [[0, 255, 2], 1])
})
