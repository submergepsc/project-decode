import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ruinsRoute, cityRoute, labRoute, zeroRoute, start, restore, update, settle, reset, unlocked, unlockHint } from '../../campaign/engine/run.ts'
import { encodeSave, decodeSave } from '../../campaign/storage/index.ts'

const all = [ruinsRoute,cityRoute,labRoute,zeroRoute]
const devices = zeroRoute.tiers.flat().map(id=>({id,initial:'',check:value=>value===id}))
const fresh = () => start(devices,'zh',zeroRoute)
const clear = (run,id) => update({...run,current:id},settle(run.tracks[id],id,'solved'))

test('four chapters cover exactly P01–P40, each story checkpoint opens its own tier',()=>{
  const ids=all.flatMap(r=>r.tiers.flat())
  assert.deepEqual(ids,Array.from({length:40},(_,i)=>'P'+String(i+1).padStart(2,'0')))
  assert.equal(all.flatMap(r=>r.story).length,12)
  for (const r of all) r.story.forEach((id,i)=>assert.ok(r.tiers[i].includes(id)))
})

test('all 16 challenge subsets leave P36 open; no subset is required for its conclusion',()=>{
  const ids=['P37','P38','P39','P40']
  assert.deepEqual(zeroRoute.story,['P36'])
  for(let mask=0;mask<16;mask++){
    let run=fresh()
    for(const [i,id] of ids.entries()){
      assert.ok(unlocked(run,id,zeroRoute))
      if(mask&(1<<i)) run=clear(run,id)
    }
    assert.equal(run.tracks.P36.best,null)
    assert.ok(unlocked(run,'P36',zeroRoute))
    const end=clear(run,'P36')
    for(const d of devices) assert.ok(unlocked(end,d.id,zeroRoute))
    assert.deepEqual(restore(end,devices,zeroRoute),end)
    const replay=update(end,reset(end.tracks.P36,''))
    assert.equal(replay.tracks.P36.best,'solved')
    assert.deepEqual(restore(replay,devices,zeroRoute),replay)
  }
})

test('R04 rejects forged clears, wrong-region imports and cross-device witnesses',()=>{
  const run=clear(fresh(),'P36')
  for(const a of all)for(const b of all) {
    const data=encodeSave({id:a.sector},a.sector)
    if(a===b) assert.equal(decodeSave(data,b.sector).id,a.sector)
    else assert.throws(()=>decodeSave(data,b.sector))
  }
  assert.throws(()=>restore(update(run,{...run.tracks.P36,witness:'P39'}),devices,zeroRoute))
  assert.throws(()=>restore({...run,current:'P35'},devices,zeroRoute))
  assert.throws(()=>restore(update(run,{...run.tracks.P36,result:'assisted'}),devices,zeroRoute))
})

test('H6 is available in every challenge without grinding or recharging',()=>{
  let run=fresh()
  for (const d of devices) {
    run={...run,current:d.id}
    for(let n=0;n<6;n++)run=unlockHint(run)
    assert.equal(run.tracks[d.id].hints,6)
    run=update(run,settle(run.tracks[d.id],d.id,'assisted'))
  }
  assert.equal(run.cu,25)
  assert.deepEqual(restore(run,devices,zeroRoute),run)
})
