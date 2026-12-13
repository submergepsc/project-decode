import assert from 'node:assert/strict'
import { test } from 'node:test'
import { labRoute, cityRoute, ruinsRoute, start, restore, update, settle, reset, unlocked } from '../../campaign/engine/run.ts'
import { encodeSave, decodeSave } from '../../campaign/storage/index.ts'

const devices = labRoute.tiers.flat().map(id=>({id, initial:'', check:value=>value==='accepted'}))
const open = run => devices.filter(d=>unlocked(run,d.id,labRoute)).map(d=>d.id)
const pass = (run,id) => update({...run,current:id},settle(run.tracks[id],'accepted','solved'))

test('R03 requires no prior save; only P26 and P30 gate the final station',()=>{
  const initial = start(devices,'zh',labRoute)
  assert.equal(initial.current,'P26')
  assert.deepEqual(open(initial),['P26'])
  const first = pass(initial,'P26')
  assert.deepEqual(open(first),['P26','P27','P28','P29','P30'])
  assert.deepEqual(open(pass(first,'P29')),open(first))
  const complete = pass(pass(first,'P30'),'P35')
  assert.deepEqual(open(complete),devices.map(d=>d.id))
  assert.deepEqual(restore(complete,devices,labRoute),complete)
  const resetFirst = update({...complete,current:'P26'},reset(complete.tracks.P26,''))
  assert.deepEqual(open(resetFirst),open(complete))
})

test('three independent slots reject imports from any other region and skipped checkpoints',()=>{
  for (const route of [ruinsRoute,cityRoute,labRoute]) {
    const raw = encodeSave({source:route.sector},route.sector)
    for (const target of [ruinsRoute,cityRoute,labRoute]) {
      if(target===route) assert.equal(decodeSave(raw,target.sector).source,route.sector)
      else assert.throws(()=>decodeSave(raw,target.sector))
    }
  }
  const fresh = start(devices,'en',labRoute)
  const skipped = pass(fresh,'P30')
  assert.throws(()=>restore(skipped,devices,labRoute))
  assert.throws(()=>restore({...fresh,current:'P35'},devices,labRoute))
  const unlockedSide = update({...fresh,current:'P27'},{...fresh.tracks.P27,hints:1})
  assert.throws(()=>restore({...unlockedSide,current:'P26'},devices,labRoute))
})
