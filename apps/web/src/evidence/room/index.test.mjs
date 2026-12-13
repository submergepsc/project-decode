import test from 'node:test'
import assert from 'node:assert/strict'
import { sample } from '../archive/index.ts'
import { create,add,group } from '../graph/index.ts'
import { report,visible } from './index.ts'
const g=group(add(create(['D01','D02']),'D01','D02','reference').value,'D02',1)
test('filtering is an induced subgraph and cannot expose other records',()=>{
  assert.deepEqual(visible(g,sample,{query:'D03',category:''}).archives,[])
  const single=visible(g,sample,{query:'',category:'1'})
  assert.equal(single.graph.nodes[0].id,'D02')
  assert.deepEqual(single.graph.edges,[])
  assert.equal(visible(g,sample,{query:'',category:''}).graph.edges.length,1)
})
test('report is scoped to earned endpoints, not the entire catalog',()=>{
  const text=report(g,sample,'Case','en')
  assert.match(text,/D01.*References.*D02/)
  assert.ok(!text.includes('D03'))
  assert.ok(!report(g,sample.slice(1),'Case','zh').includes('D02'))
})
