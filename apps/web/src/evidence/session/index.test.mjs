import assert from 'node:assert/strict'
import { test } from 'node:test'
import { add, move } from '../graph/index.ts'

let sequence = 0
const fresh = () => import('./index.ts?test=' + ++sequence)
const nodes = history => history.graph.nodes.map(pin=>pin.id).sort()
const demo = ['D01','D02','D03','D04','D05']

function mockStorage(t) {
  const prior = Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const data = new Map()
  const bank = {
    reads:[], writes:[], denyRead:false, denyWrite:false,
    getItem(key) {
      this.reads.push(key)
      if (this.denyRead) throw new Error('Permission denied')
      return data.get(key) ?? null
    },
    setItem(key,value) {
      if (this.denyWrite) throw new Error('Quota exceeded')
      this.writes.push(key)
      data.set(key,value)
    },
  }
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:bank})
  t.after(() => {
    if (prior) Object.defineProperty(globalThis,'localStorage',prior)
    else Reflect.deleteProperty(globalThis,'localStorage')
  })
  return {bank,data}
}

function wire(graph,from,to,type='reference') {
  const linked = add(graph,from,to,type)
  assert.equal(linked.ok,true)
  return linked.value
}

test('demo and formal relations use independent keys and never touch original campaign storage', async t => {
  const {bank,data} = mockStorage(t)
  const api = await fresh()
  data.set('decode.campaign.original','ORIGINAL_CAMPAIGN_PAYLOAD')
  const first = api.open('demo',[...demo,'P01'])
  const blank = api.open('case',[])
  assert.deepEqual(nodes(first),demo)
  assert.deepEqual(nodes(blank),[])
  const example = api.commit(first,wire(first.graph,'D01','D02'))
  const formal = api.acquire(blank,['P01','P02','P02','D01','P00','P41','P99'])
  assert.deepEqual(nodes(formal),['P01','P02'])
  const linked = api.commit(formal,wire(formal.graph,'P01','P02','depends'))
  assert.equal(api.save('case',example),false)
  assert.equal(api.save('demo',linked),false)
  assert.equal(api.save('demo',example),true)
  assert.equal(api.save('case',linked),true)
  assert.equal(api.save('case',linked),true)
  const afterRefresh = await fresh()
  assert.deepEqual(afterRefresh.rememberedIds('case'),['P01','P02'])
  assert.deepEqual(afterRefresh.open('case',['P01','P02']).graph.edges,linked.graph.edges)
  assert.deepEqual(afterRefresh.open('demo',demo).graph.edges,example.graph.edges)
  assert.ok(bank.reads.every(key=>key===api.storageKeyPrefix+'demo' || key===api.storageKeyPrefix+'case'))
  assert.deepEqual(bank.writes,[api.storageKeyPrefix+'demo',api.storageKeyPrefix+'case'])
  assert.equal(data.get('decode.campaign.original'),'ORIGINAL_CAMPAIGN_PAYLOAD')
  assert.doesNotMatch(data.get(api.storageKeyPrefix+'case'),/ORIGINAL_CAMPAIGN_PAYLOAD|title|description|tags/)
})

test('newly acquired IDs join current, past and future without dropping relations or positions', async t => {
  mockStorage(t)
  const api = await fresh()
  const base = api.open('case',['P01','P02'])
  const linked = api.commit(base,wire(base.graph,'P02','P01','cause'))
  const moved = api.commit(linked,move(linked.graph,'P01',101,505))
  const beforeMove = api.undo(moved)
  assert.equal(beforeMove.future.length,1)
  assert.equal(api.acquire(beforeMove,['P01','D05']),beforeMove)
  const expanded = api.acquire(beforeMove,['P03','P40'])
  assert.deepEqual(nodes(expanded),['P01','P02','P03','P40'])
  assert.deepEqual(expanded.graph.edges,linked.graph.edges)
  assert.equal(expanded.past.length,beforeMove.past.length)
  assert.equal(expanded.future.length,1)
  const oldNodes = api.undo(expanded)
  assert.deepEqual(nodes(oldNodes),nodes(expanded))
  assert.deepEqual(oldNodes.graph.edges,[])
  const movedAgain = api.redo(expanded)
  assert.deepEqual(nodes(movedAgain),nodes(expanded))
  assert.equal(movedAgain.graph.nodes.find(pin=>pin.id==='P01').x,101)
  assert.equal(api.save('case',expanded),true)
  assert.equal(api.save('case',beforeMove),false,'outdated History cannot erase newly acquired IDs')
  const continued = (await fresh()).open('case',['P01','P02','P03','P04','P40'])
  assert.deepEqual(nodes(continued),['P01','P02','P03','P04','P40'])
  assert.deepEqual(continued.graph.edges,linked.graph.edges)
  assert.deepEqual(nodes(api.open('case',['P01'])),['P01'],'revoked or unapproved saved IDs are not restored')
  assert.equal(api.storageStatus('case'),'corrupt')
})

test('invalid edges, duplicates and fabricated history cannot be written', async t => {
  const {data} = mockStorage(t)
  const api = await fresh()
  const base = api.open('case',['P01','P02'])
  const withEdge = api.commit(base,wire(base.graph,'P01','P02'))
  assert.equal(api.commit(withEdge,JSON.parse(JSON.stringify(withEdge.graph))),withEdge)
  const denied = { ...withEdge.graph, edges:[{...withEdge.graph.edges[0],from:'P03'}] }
  assert.equal(api.commit(withEdge,denied),withEdge)
  assert.equal(api.save('case',{...withEdge}),false)
  assert.equal(data.size,0)
  const undone = api.undo(withEdge)
  const duplicate = api.commit(undone,undone.graph)
  assert.equal(duplicate,undone)
  assert.deepEqual(api.redo(duplicate).graph.edges,withEdge.graph.edges)
  const branch=api.commit(undone,move(undone.graph,'P01',180,410))
  assert.equal(branch.future.length,0)
})

test('invalid version, bad checksum and unauthorized graph data are rejected without silently rewriting the save', async t => {
  const { bank,data } = mockStorage(t)
  const api=await fresh()
  const allowed=['P01','P02']
  const starter=api.open('case',allowed)
  api.save('case',api.commit(starter,wire(starter.graph,'P01','P02','unknown')))
  const key=api.storageKeyPrefix+'case'
  const good=data.get(key)
  const changed=JSON.parse(good)
  changed.history.graph.edges[0].to='P03'
  let hash=0x811c9dc5
  const source=JSON.stringify(changed.history)
  for(let i=0;i<source.length;i++) hash=Math.imul(hash ^ source.charCodeAt(i),0x01000193)
  changed.hash=(hash>>>0).toString(16).padStart(8,'0')
  for(const invalid of [good.slice(0,-2),good.replace('"version":1','"version":9'),
    good.replace('"unknown"','"related"'),JSON.stringify(changed)]){
    data.set(key,invalid)
    assert.deepEqual(api.rememberedIds('case'),[])
    assert.equal(api.storageStatus('case'),'corrupt')
    assert.deepEqual(api.open('case',allowed).graph.edges,[])
    assert.equal(data.get(key),invalid)
  }
  assert.equal(bank.writes.length,1)
})

test('read/write failure holds new drafts in memory and retries without preferring a stale durable draft', async t => {
  const {bank,data}=mockStorage(t)
  const api=await fresh()
  const allowed=['P01','P02']
  const starter=api.open('case',allowed)
  assert.equal(api.save('case',starter),true)
  const old=data.get(api.storageKeyPrefix+'case')
  bank.denyWrite=true
  const linked=api.commit(starter,wire(starter.graph,'P02','P01'))
  assert.equal(api.save('case',linked),false)
  assert.equal(api.storageStatus('case'),'memory')
  assert.deepEqual(api.open('case',allowed).graph.edges,linked.graph.edges)
  assert.equal(data.get(api.storageKeyPrefix+'case'),old)
  bank.denyRead=true
  assert.deepEqual(api.rememberedIds('case'),allowed)
  assert.deepEqual(nodes(api.open('demo',demo)),demo)
  assert.equal(api.storageStatus('demo'),'memory')
  bank.denyRead=bank.denyWrite=false
  assert.equal(api.save('case',api.open('case',allowed)),true)
  assert.deepEqual((await fresh()).open('case',allowed).graph.edges,linked.graph.edges)
})

test('throwing storage getter keeps a bounded 40-frame local history', async t => {
  mockStorage(t)
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('No storage')}})
  const api=await fresh()
  let history=api.open('case',['P01'])
  assert.equal(api.storageStatus('case'),'memory')
  for(let i=1;i<=api.historyLimit+3;i++) history=api.commit(history,move(history.graph,'P01',i,50))
  assert.equal(history.past.length,39)
  assert.equal(history.past[0].nodes[0].x,4)
  history=api.undo(history)
  assert.equal(api.save('case',history),false)
  assert.deepEqual(api.open('case',['P01']),history)
})
