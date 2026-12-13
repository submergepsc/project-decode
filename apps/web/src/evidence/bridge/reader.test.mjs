import test from 'node:test'
import assert from 'node:assert/strict'
import { settle, start, reset } from '../../campaign/engine/run.ts'
import { encodeSave } from '../../campaign/storage/index.ts'
import { readEarned } from './reader.ts'

function fixture(sector) {
  const devices = ['P01', 'P02'].map(id => ({
    id, title: ['标题', 'Title'], difficulty: 'D1',
    initial: '', solution: id + '-goal',
    check: draft => draft === id + '-goal' || ['错误', 'Wrong'],
  }))
  const route = { sector, story: ['P01', 'P02'], tiers: [['P01'], ['P02']] }
  return { route, devices }
}
const profiles = Object.fromEntries(['r01', 'r02', 'r03', 'r04'].map(sector => [sector, fixture(sector)]))
const opened = sector => start(profiles[sector].devices, 'zh', profiles[sector].route)
const read = (sector, payload) => readEarned(encodeSave(payload, sector), profiles)
const errorCode = result => result.ok ? 'OK' : result.code

test('valid exports identify the chapter but grant only previously earned best completions', () => {
  for (const sector of ['r01', 'r02', 'r03', 'r04']) {
    const run = opened(sector)
    assert.deepEqual(read(sector, run), { ok: true, value: { sector, ids: [] } })
    run.tracks.P01 = settle(run.tracks.P01, 'P01-goal', 'solved')
    assert.deepEqual(read(sector, run), { ok: true, value: { sector, ids: ['P01'] } })
    run.tracks.P01 = reset(run.tracks.P01, '')
    assert.deepEqual(read(sector, run), { ok: true, value: { sector, ids: ['P01'] } })
  }
})

test('earned assisted completions are accepted only with the real unlocked hint steps', () => {
  const run = opened('r01')
  run.tracks.P01 = settle(run.tracks.P01, 'P01-goal', 'assisted')
  assert.equal(errorCode(read('r01', run)), 'SAVE_CORRUPT')
  run.tracks.P01.hints = 6
  assert.deepEqual(read('r01', run), { ok: true, value: { sector: 'r01', ids: ['P01'] } })
})

test('a valid checksum does not admit a forged result or reward a locked device', () => {
  const run = opened('r02')
  run.tracks.P01.best = 'solved'
  run.tracks.P01.witness = 'counterfeit'
  assert.equal(errorCode(read('r02', run)), 'SAVE_CORRUPT')
  run.tracks.P01.best = null
  run.tracks.P01.witness = null
  run.tracks.P02 = settle(run.tracks.P02, 'P02-goal', 'solved')
  assert.equal(errorCode(read('r02', run)), 'SAVE_CORRUPT')
})

test('bad checksums, unknown chapter envelopes, malformed or oversized imports never grant anything', () => {
  const good = encodeSave(opened('r03'), 'r03')
  const modified = JSON.parse(good)
  modified.payload.cu = 999
  assert.equal(errorCode(readEarned(JSON.stringify(modified), profiles)), 'SAVE_CORRUPT')
  assert.equal(errorCode(readEarned('{"format":"project-decode/workbench"}', profiles)), 'SAVE_SCHEMA')
  assert.equal(errorCode(readEarned('{"format":', profiles)), 'SAVE_CORRUPT')
  assert.equal(errorCode(readEarned('界'.repeat(349_526), profiles)), 'SAVE_TOO_LARGE')
  assert.equal(errorCode(readEarned(null, profiles)), 'SAVE_CORRUPT')
})
