import test from 'node:test'
import assert from 'node:assert/strict'
import { edit, restore, reset, settle, start, story, unlockHint, unlocked, update } from './run.ts'

const devices = Array.from({length:15},(_,i) => ({
  id:'P'+String(i+1).padStart(2,'0'),initial:'',check:d=> d==='pass' || ['未通过','Try again'],
}))

test('branch missions are optional; only completed backbone devices open the ending', () => {
  let run = start(devices)
  assert.equal(unlocked(run,'P15'),false)
  for (const id of story) {
    assert.equal(unlocked(run,id),true)
    run = {...run,current:id}
    for (let i=0;i<6;i++) run = unlockHint(run)
    run = update(run,settle(run.tracks[id],'pass','assisted'))
  }
  assert.equal(run.cu,25)
  assert.deepEqual(restore(JSON.parse(JSON.stringify(run)),devices),run)
  assert.equal(devices.every(d=>unlocked(run,d.id)),true)
})
test('reset preserves rewards and hints; assisted clears can improve but never downgrade', () => {
  let run = start(devices)
  for(let i=0;i<6;i++)run=unlockHint(run)
  assert.equal(unlockHint(run),run)
  const helped=settle(run.tracks.P01,'pass','assisted')
  assert.equal(settle(helped,'pass','assisted'),helped)
  const retry=reset(helped,'')
  assert.equal(retry.best,'assisted')
  assert.equal(retry.hints,6)
  const better=settle(retry,'pass','solved')
  assert.equal(settle(reset(better,''),'pass','assisted').best,'solved')
  assert.equal(unlocked(update(run,retry),'P04'),true)
})
test('historical edits discard redo without changing the source',()=>{
  const t=edit(edit(start(devices).tracks.P01,'a'),'b')
  assert.deepEqual(edit({...t,cursor:1},'c').history,['','a','c'])
  assert.deepEqual(t.history,['','a','b'])
})
test('save import rejects fabricated rewards, broken cursors, skipped gates and negative balances',()=>{
  const run=start(devices)
  for(const bad of [{...run,current:'P15'},{...run,cu:-1},update(run,{...run.tracks.P01,best:'solved'}),
     update(run,{...run.tracks.P01,witness:'bad',best:'solved'}),update(run,{...run.tracks.P01,cursor:10})]){
    assert.throws(()=>restore(bad,devices))
  }
})
