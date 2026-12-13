import assert from 'node:assert/strict'
import test from 'node:test'
import {starter,readDraft,examine,place,drop,unlink,pretty} from './index.ts'
import {ops} from '../ops/index.ts'
import {runGraph,exportGraph} from '../graph/index.ts'

test('demo, unlinked drafts, deletion, and multiple outputs survive validation',()=>{
  assert.deepEqual(runGraph(starter).value.outputs,['ggVG"+y'])
  const noInput=unlink(starter,starter.edges[0])
  assert.equal(noInput.edges.length,1)
  assert.ok(!runGraph(noInput).ok)
  assert.deepEqual(readDraft(exportGraph(noInput)).value,noInput)
  const two=place(starter,ops.output)
  assert.deepEqual(two.outputs,['n3','n4'])
  assert.deepEqual(drop(two,'n4'),starter)
  assert.equal(drop(starter,'n2').edges.length,0)
  assert.equal(starter.edges.length,2)
  assert.equal(pretty(''), '""')
})
test('parameter contracts apply to incomplete imports as well as UI edits',()=>{
  for(const op of Object.values(ops))assert.ok(examine(place(starter,op)).ok,op.id)
  for(const type of ['bytes','filter','slice','int','bits','matrix','grid','bool']){
    const g=place(starter,ops[type])
    g.nodes.at(-1).param='bad param'
    assert.equal(readDraft(JSON.stringify(g)).code,'PARAM',type)
  }
  assert.equal(readDraft(JSON.stringify({...starter,outputs:[]})).code,'OUTPUT')
  assert.equal(readDraft(JSON.stringify({...starter,script:'ignored'})).ok,false)
})
