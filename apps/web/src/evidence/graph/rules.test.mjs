import assert from 'node:assert/strict'
import { test } from 'node:test'
import { add, arrange, create, extend, group, move, remove, validate } from './index.ts'

const ids=['P01','P02','P03','P04','P05']
const next=result=>{
  assert.equal(result.ok,true,result.ok?'':result.message.join(' / '))
  return result.value
}
const failed=(result,code)=>{
  assert.equal(result.ok,false)
  assert.equal(result.code,code)
  assert.ok(result.message.length===2 && result.message.every(Boolean))
}
const frozen=graph=>{
  graph.nodes.forEach(Object.freeze)
  graph.edges.forEach(Object.freeze)
  Object.freeze(graph.nodes)
  Object.freeze(graph.edges)
  return Object.freeze(graph)
}

test('empty collection is valid and existing acquired archives begin with no hypotheses',()=>{
  assert.deepEqual(create([]),{nodes:[],edges:[]})
  assert.deepEqual(next(validate(create([]),[])),{nodes:[],edges:[]})
  const demo=create(ids)
  assert.deepEqual(demo.nodes.map(node=>node.id),ids)
  assert.deepEqual(demo.nodes.map(({x,y})=>[x,y]),[[24,24],[264,24],[504,24],[24,178],[264,178]])
  const full=Array.from({length:80},(_,i)=>'A'+i)
  const all=next(validate(arrange(create(full)),full))
  assert.equal(new Set(all.nodes.map(({x,y})=>x+':'+y)).size,80)
  assert.ok(demo.nodes.every(({group})=>group===0))
  assert.deepEqual(demo.edges,[])
  assert.deepEqual(create([...ids,'P02']),demo)
})

test('all five relationship types, cycles, reverse links and same-direction mixed types are valid',()=>{
  const empty=frozen(create(ids))
  let graph=empty
  for (const type of ['related','cause','reference','depends','unknown']) {
    graph=next(add(graph,'P01','P02',type))
  }
  graph=next(add(graph,'P02','P03','related'))
  graph=next(add(graph,'P03','P01','related'))
  graph=next(add(graph,'P02','P01','related'))
  assert.equal(graph.edges.length,8)
  assert.equal(new Set(graph.edges.map(edge=>edge.id)).size,8)
  assert.equal(graph.edges.filter(edge=>edge.from==='P01'&&edge.to==='P02').length,5)
  assert.equal(graph.nodes,empty.nodes)
  assert.deepEqual(empty.edges,[])
  assert.deepEqual(next(validate(graph,ids)),graph)
  assert.ok(graph.edges.every(edge=>Object.keys(edge).sort().join() === 'from,id,to,type'))
})

test('self links and exact duplicate actions preserve state, and repeating a removal is a no-op',()=>{
  const graph=frozen(next(add(create(ids),'P01','P02','cause')))
  failed(add(graph,'P01','P01','related'),'SELF_LINK')
  failed(add(graph,'P01','P02','cause'),'DUP_LINK')
  failed(add(graph,'P01','P99','related'),'ENDPOINT')
  failed(add(graph,'P01','P02','solved'),'RELATION')
  const id=graph.edges[0].id
  assert.equal(remove(graph,'no_such_edge'),graph)
  const removed=remove(graph,id)
  assert.deepEqual(removed.edges,[])
  assert.equal(removed.nodes,graph.nodes)
  assert.equal(remove(removed,id),removed)
  assert.ok(add(removed,'P01','P02','cause').ok,'removal permits linking again')
  assert.equal(graph.edges.length,1)
})

test('group, ungroup, move and automatic arrangement cannot alter relationships',()=>{
  const graph=frozen(next(add(create(ids),'P01','P05','depends')))
  const grouped=group(graph,'P01',3)
  assert.equal(grouped.nodes[0].group,3)
  assert.equal(grouped.edges,graph.edges)
  assert.equal(group(grouped,'P01',3),grouped)
  assert.equal(group(grouped,'P01',-1),grouped)
  assert.equal(group(grouped,'P88',1),grouped)
  const moved=move(grouped,'P01',-42.2,2399.8)
  assert.deepEqual(moved.nodes[0],{id:'P01',x:0,y:2400,group:3})
  assert.equal(moved.edges,graph.edges)
  assert.equal(move(moved,'P01',NaN,12),moved)
  assert.equal(move(moved,'P01',12,Infinity),moved)
  assert.equal(move(moved,'P01',0,2400),moved)
  const laidOut=arrange(moved)
  assert.deepEqual(laidOut.nodes.map(({id,group})=>[id,group]),moved.nodes.map(({id,group})=>[id,group]))
  assert.deepEqual(laidOut.nodes[0],{id:'P01',x:264,y:178,group:3})
  assert.equal(laidOut.edges,graph.edges)
  assert.equal(arrange(laidOut),laidOut)
  assert.equal(group(laidOut,'P01',0).nodes[0].group,0)
})

test('new acquisitions find open cards without rewiring or resetting prior hypotheses',()=>{
  let first=create(ids.slice(0,2))
  first=move(first,'P02',500,24)
  first=group(first,'P01',2)
  first=frozen(next(add(first,'P01','P02','reference')))
  const expanded=extend(first,['P01','P02','P03','P03','P04'])
  assert.equal(expanded.edges,first.edges)
  assert.equal(expanded.nodes[0],first.nodes[0])
  assert.equal(expanded.nodes[1],first.nodes[1])
  assert.deepEqual(expanded.nodes.slice(2),[{id:'P03',x:264,y:24,group:0},{id:'P04',x:24,y:178,group:0}])
  assert.equal(extend(expanded,['P04','P01']),expanded)
  assert.equal(next(validate(expanded,ids.slice(0,4))).edges.length,1)
})

test('invalid imports reject unacquired archives, extra fields, duplicate identities and unsafe coordinates',()=>{
  const graph=create(ids)
  const clone=()=>structuredClone(graph)
  const mutate=change=>{const draft=clone();change(draft);return draft}
  for(const raw of [null,[],new Date(),{nodes:{},edges:[]},{...graph,answer:true}])failed(validate(raw,ids),'FORMAT')
  failed(validate(mutate(g=>g.nodes[0].id='P99'),ids),'UNAVAILABLE')
  failed(validate(mutate(g=>g.nodes[0].id='P01\n'),ids),'ARCHIVE_ID')
  failed(validate(mutate(g=>g.nodes[1].id='P01'),ids),'DUP_NODE')
  failed(validate(mutate(g=>g.nodes.pop()),ids),'MISSING_NODE')
  failed(validate(mutate(g=>g.nodes[0].unlocked=true),ids),'FORMAT')
  for (const [key,values] of [['x',[-1,3001,0.3,NaN,Infinity,'20']],['y',[-1,2401,1.1]],['group',[4,-1,0.4,'1']]]) {
    for(const value of values)failed(validate(mutate(g=>g.nodes[0][key]=value),ids),'FORMAT')
  }
  failed(validate(mutate(g=>g.edges.push({id:'x',from:'P01',to:'P99',type:'related'})),ids),'ENDPOINT')
  failed(validate(mutate(g=>g.edges.push({id:'x',from:'P01',to:'P01',type:'related'})),ids),'SELF_LINK')
  failed(validate(mutate(g=>g.edges.push({id:'x',from:'P01',to:'P03',type:'correct'})),ids),'RELATION')
  const seedEdge={id:'wire-01',from:'P01',to:'P02',type:'related'}
  failed(validate(mutate(g=>g.edges.push(seedEdge,{...seedEdge,id:'wire-02'})),ids),'DUP_LINK')
  failed(validate(mutate(g=>g.edges.push(seedEdge,{...seedEdge,to:'P04'})),ids),'DUP_EDGE_ID')
  failed(validate({...graph,nodes:Array(81)},ids),'LIMIT')
  failed(validate({...graph,edges:Array(801)},ids),'LIMIT')
  failed(validate({...graph,nodes:Array(5)},ids),'FORMAT')
  assert.throws(()=>create(['bad\n']),/ARCHIVE_ID/)
})

test('validating an import copies fields and edge allocation avoids an imported ID collision',()=>{
  const raw=create(ids)
  raw.edges.push({id:'P02~cause~P03',from:'P01',to:'P05',type:'reference'})
  const graph=next(validate(raw,ids))
  raw.nodes[0].x=999
  raw.edges[0].to='P99'
  assert.equal(graph.nodes[0].x,24)
  assert.equal(graph.edges[0].to,'P05')
  const extended=next(add(graph,'P02','P03','cause'))
  assert.deepEqual(extended.edges.map(({id})=>id),['P02~cause~P03','P02~cause~P03~1'])
  assert.ok(validate(extended,ids).ok)
  const withGetter={nodes:graph.nodes}
  Object.defineProperty(withGetter,'edges',{enumerable:true,get(){throw new Error('unexpected active field')}})
  failed(validate(withGetter,ids),'FORMAT')
})
