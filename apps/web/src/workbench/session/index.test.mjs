import assert from 'node:assert/strict'
import { test } from 'node:test'

const graph = (x = 0, param = '65,66') => ({
  nodes: [{id:'n1',type:'bytes',x,y:50,param}], edges:[], outputs:[],
})
let sequence = 0
const fresh = () => import('./index.ts?session=' + ++sequence)

function mockStorage(t) {
  const previous = Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const data = new Map()
  const bank = {
    writes:0, blockRead:false, blockWrite:false,
    getItem(key) {
      if (this.blockRead) throw new Error('Permission denied')
      return data.get(key) ?? null
    },
    setItem(key,value) {
      if (this.blockWrite) throw new Error('Storage quota exhausted')
      data.set(key,value)
      this.writes++
    },
  }
  Object.defineProperty(globalThis,'localStorage',{configurable:true, value:bank})
  t.after(() => {
    if (previous) Object.defineProperty(globalThis,'localStorage',previous)
    else Reflect.deleteProperty(globalThis,'localStorage')
  })
  return {bank,data}
}

test('history deduplicates equivalent graphs and branches only on a valid new edit', async () => {
  const { open,commit,undo,redo } = await fresh()
  const initial = open('invalid-test-slot',graph())
  const identical = {outputs:[], edges:[], nodes:[{param:'65,66',y:50,x:0,type:'bytes',id:'n1'}]}
  assert.equal(commit(initial,identical),initial)
  assert.equal(undo(initial),initial)
  assert.equal(redo(initial),initial)
  const g1 = commit(initial,graph(10))
  const next = graph(20)
  const g2 = commit(g1,next)
  next.nodes[0].x = 999
  assert.equal(g2.graph.nodes[0].x,20)
  const prev = undo(g2)
  assert.equal(prev.graph.nodes[0].x,10)
  assert.deepEqual(redo(prev),g2)
  assert.equal(commit(prev,graph(10)),prev,'no-op does not clear redo')
  assert.equal(commit(prev,{nodes:[{...graph().nodes[0],type:'invented'}],edges:[],outputs:[]}),prev)
  assert.equal(redo(prev).graph.nodes[0].x,20,'invalid edit does not clear redo')
  const branched = commit(prev,graph(30))
  assert.deepEqual(branched.future,[])
  assert.equal(undo(branched).graph.nodes[0].x,10)
})

test('each local key recovers independently including undo/redo position', async t => {
  const { bank,data } = mockStorage(t)
  const first = await fresh()
  const initial = graph()
  for (const [i,id] of ['free','t1','t2','t3'].entries()) {
    const a = first.open(id,initial)
    const b = first.commit(a,graph(10+i))
    const c = first.commit(b,graph(20+i))
    assert.equal(first.save(id,first.undo(c)),true)
  }
  assert.equal(data.size,4)
  assert.equal(bank.writes,4)
  const second = await fresh()
  for (const [i,id] of ['free','t1','t2','t3'].entries()) {
    const recovered = second.open(id,initial)
    assert.equal(second.storageStatus(id),'saved')
    assert.equal(recovered.graph.nodes[0].x,10+i)
    assert.equal(second.redo(recovered).graph.nodes[0].x,20+i)
    assert.equal(second.undo(recovered).graph.nodes[0].x,0)
    assert.equal(second.save(id,recovered),true)
  }
  assert.equal(bank.writes,4,'unchanged saves do not trigger another write')
  assert.equal(second.save('__proto__',second.open('free',initial)),false)
  assert.equal(data.size,4)
})

test('a verified exercise stays solved on reset, edits, undo/redo and refresh', async t => {
  mockStorage(t)
  const first = await fresh()
  const starter = graph()
  const draft = first.commit(first.open('t2',starter),graph(42))
  assert.equal(first.save('t2',{ ...draft,solved:true }),true)
  const restored = first.open('t2',starter)
  assert.equal(restored.solved,true)
  assert.equal(first.undo(restored).solved,true)
  assert.equal(first.redo(first.undo(restored)).solved,true)
  assert.equal(first.commit(restored,graph(1)).solved,true)
  assert.equal(first.save('t2',{past:[],future:[],graph:starter,solved:false}),true)
  const afterRefresh = await fresh()
  assert.equal(afterRefresh.open('t2',starter).solved,true)
  assert.equal(afterRefresh.open('free',starter).solved,false)
  assert.equal(afterRefresh.open('t1',starter).solved,false)
})

test('damaged, mismatched and structurally invalid saves are not hydrated', async t => {
  const { data } = mockStorage(t)
  const module = await fresh()
  const { storageKeyPrefix,open,commit,save,storageStatus } = module
  const starting = graph(2)
  save('t1',commit(open('t1',starting),graph(60)))
  const key = storageKeyPrefix + 't1'
  const valid = data.get(key)
  data.set(storageKeyPrefix + 't2',valid)
  assert.equal(open('t2',starting).graph.nodes[0].x,2)
  assert.equal(storageStatus('t2'),'corrupt')
  const parsed = JSON.parse(valid)
  parsed.history.solved = true
  data.set(key,JSON.stringify(parsed))
  assert.equal(open('t1',starting).solved,false)
  assert.equal(storageStatus('t1'),'corrupt')
  assert.equal(open('t1',starting).graph.nodes[0].x,2)
  data.set(key,valid.slice(0,-4))
  assert.equal(storageStatus('t1'),'corrupt')
  assert.equal(open('t1',starting).graph.nodes[0].x,2)
  const malformed = JSON.parse(valid)
  malformed.history.past[0].nodes[0].type = 'unlisted'
  let hash = 0x811c9dc5
  for (const c of JSON.stringify(malformed.history)) hash=Math.imul(hash ^ c.charCodeAt(0),0x01000193)
  malformed.checksum = (hash >>> 0).toString(16).padStart(8,'0')
  data.set(key,JSON.stringify(malformed))
  assert.equal(open('t1',starting).graph.nodes[0].x,2,'schema rejected even with a new checksum')
  assert.equal(save('t1',{graph:starting,past:[starting],future:[],solved:false}),false)
})

test('read and write failure preserve temporary work without falling back to stale data', async t => {
  const {bank,data} = mockStorage(t)
  const module = await fresh()
  const {storageKeyPrefix,open,commit,save,storageStatus} = module
  const starter = graph()
  assert.equal(save('free',commit(open('free',starter),graph(10))),true)
  const durable = data.get(storageKeyPrefix + 'free')
  bank.blockWrite = true
  assert.equal(save('free',commit(open('free',starter),graph(20))),false)
  assert.equal(storageStatus('free'),'memory')
  assert.equal(open('free',starter).graph.nodes[0].x,20)
  assert.equal(data.get(storageKeyPrefix + 'free'),durable)
  assert.equal(open('t1',starter).graph.nodes[0].x,0)
  bank.blockRead = true
  assert.equal(open('free',starter).graph.nodes[0].x,20)
  assert.equal(storageStatus('t2'),'new')
  assert.equal(open('t2',starter).graph.nodes[0].x,0)
  assert.equal(storageStatus('t2'),'memory')
  bank.blockRead = bank.blockWrite = false
  assert.equal(save('free',open('free',starter)),true)
  assert.equal(storageStatus('free'),'saved')
  assert.equal((await fresh()).open('free',starter).graph.nodes[0].x,20)
})

test('throwing localStorage getter is handled and history is bounded', async t => {
  mockStorage(t)
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('Unavailable')}})
  const {historyLimit,open,commit,undo,save,storageStatus} = await fresh()
  let history = open('t3',graph())
  assert.equal(storageStatus('t3'),'memory')
  for (let i=1;i<=historyLimit+3;i++) history=commit(history,graph(i))
  assert.equal(history.past.length,historyLimit-1)
  assert.equal(history.graph.nodes[0].x,historyLimit+3)
  assert.equal(history.past[0].nodes[0].x,4)
  history=undo(history)
  assert.equal(save('t3',history),false)
  assert.deepEqual(open('t3',graph()),history)
})
