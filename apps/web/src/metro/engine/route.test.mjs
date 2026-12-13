import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cityRoute, ruinsRoute, start, restore, update, settle, reset, unlocked } from '../../campaign/engine/run.ts'
import { encodeSave, decodeSave } from '../../campaign/storage/index.ts'

const devices = cityRoute.tiers.flat().map(id => ({id, initial:'', check:value => value === 'pass'}))
const open = run => devices.filter(d=>unlocked(run,d.id,cityRoute)).map(d=>d.id)
const pass = (run,id) => update({...run,current:id}, settle(run.tracks[id],'pass','solved'))

test('R02 has exactly two gates; optional tasks never gate the ending', () => {
  const run = start(devices,'zh',cityRoute)
  assert.equal(run.current,'P16')
  assert.deepEqual(open(run),['P16'])
  const first = pass(run,'P16')
  assert.deepEqual(open(first),['P16','P17','P18','P19','P20'])
  assert.deepEqual(open(pass(first,'P19')),open(first))
  const last = pass(pass(first,'P20'),'P25')
  assert.deepEqual(open(last),devices.map(d=>d.id))
  assert.deepEqual(restore(last,devices,cityRoute),last)
  const replay = update({...last,current:'P16'},reset(last.tracks.P16,''))
  assert.deepEqual(open(replay),open(last))
  assert.deepEqual(restore(replay,devices,cityRoute),replay)
})

test('cross-chapter JSON, missing tracks, stale drafts behind gates and skipped checkpoints are rejected', () => {
  const run = start(devices,'en',cityRoute)
  const expected = encodeSave(run,'r02')
  assert.equal(JSON.parse(expected).format,'project-decode/r02')
  assert.deepEqual(decodeSave(expected,'r02'),run)
  assert.throws(()=>decodeSave(expected))
  assert.throws(()=>decodeSave(encodeSave(run),'r02'))
  assert.throws(()=>restore(run,devices,ruinsRoute))
  const draft = update({...run,current:'P18'},{...run.tracks.P18,history:['invalid']})
  for (const bad of [{...run,current:'P25'},pass(run,'P20'),{...draft,current:'P16'},{...run,tracks:{}}]) {
    assert.throws(()=>restore(bad,devices,cityRoute))
  }
})
