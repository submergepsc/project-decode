import assert from 'node:assert/strict'
import test from 'node:test'
import { active, logs, notes, target, trace } from './data.ts'
import { ruinsRoute,cityRoute,labRoute,zeroRoute } from '../campaign/engine/run.ts'
import { r01 } from './r01.ts'
import { r02 } from './r02.ts'
import { r03 } from './r03.ts'
import { r04 } from './r04.ts'

const routes=[ruinsRoute,cityRoute,labRoute,zeroRoute]
const ids=Array.from({length:40},(_,i)=>'P'+String(i+1).padStart(2,'0'))
test('one independent note per device, partitioned by real route membership',()=>{
  const chapters=[r01,r02,r03,r04]
  assert.deepEqual(Object.keys(notes),ids)
  for(const [i,route] of routes.entries()){
    assert.deepEqual(Object.keys(chapters[i]),route.tiers.flat().sort())
    assert.ok(route.story.every(id=>Object.hasOwn(notes,id)))
  }
  assert.equal(routes.flatMap(r=>r.story).length,12)
})
test('every note has short, localised goal, controls, success, concept and example; no disguised hint',()=>{
  const lengths={goal:42,controls:60,pass:48,concept:84,example:85}
  const seen=new Set()
  for(const [id,note] of Object.entries(notes)){
    assert.deepEqual(Object.keys(note).sort(),Object.keys(lengths).sort(),id)
    for(const [field,pair] of Object.entries(note)){
      const [zh,en]=pair, name=id+'.'+field
      assert.equal(pair.length,2)
      assert.match(zh,/\p{Script=Han}/u,name)
      assert.match(en,/[A-Za-z]{2}/,name)
      assert.doesNotMatch(en,/\p{Script=Han}/u,name)
      assert.ok(zh.length<=lengths[field],name+' is too long')
      assert.ok(en.length<260,name+' English needs editing')
      assert.doesNotMatch(zh+' '+en,/\bH[1-6]\b|应用辅助解|待补|TODO|https?:\/\//,name)
    }
    assert.ok(!seen.has(note.example[0]),id+' repeated example')
    seen.add(note.example[0])
  }
})
test('tutorial only: a two-hop pulse reaches Z; second pulse cannot go upstream',()=>{
  assert.deepEqual(trace(0),[0,0,0])
  assert.deepEqual(trace(1),[1,1,1])
  assert.deepEqual(trace(2),[1,0,0])
  assert.deepEqual(trace(2),target)
  assert.deepEqual(trace(0),[0,0,0])
  for(const s of notes.P18.example)assert.match(s,/X\s*→\s*Y\s*→\s*Z/)
})
test('tutorial only: start inclusive, end exclusive, no carry after last interval',()=>{
  assert.equal(active('08:29'),undefined)
  assert.equal(active('08:30'),logs[0])
  assert.equal(active('08:59'),logs[0])
  assert.equal(active('09:00'),logs[1])
  assert.equal(active('09:29'),logs[1])
  assert.equal(active('09:30'),undefined)
  for(const s of notes.P12.example)assert.ok(s.includes('Q')&&s.includes('U')&&s.includes('09:00'))
})
