import assert from 'node:assert/strict'
import { test } from 'node:test'
import { OperationError, ops } from './index.ts'
import { maxItems, maxText } from './values.ts'

const run = (type,inputs={},param='') => ops[type].run(inputs,param)
const out = (type,inputs={},param='') => run(type,inputs,param).out
const fails = (fn,code) => assert.throws(fn,error=>{
  assert.ok(error instanceof OperationError)
  assert.equal(error.code,code)
  assert.equal(error.messagePair.length,2)
  assert.ok(error.messagePair.every(part=>part.length>0))
  return true
})

test('the immutable allowlist defines stable typed ports with no prototype names',()=>{
  assert.equal(Object.getPrototypeOf(ops), null)
  assert.ok(Object.isFrozen(ops))
  assert.equal(ops.constructor,undefined)
  assert.equal(ops.__proto__,undefined)
  for (const [id,node] of Object.entries(ops)) {
    assert.equal(node.id,id)
    assert.equal(node.baseCost,0)
    assert.ok(Object.isFrozen(node) && Object.isFrozen(node.inputs) && Object.isFrozen(node.outputs))
    assert.equal(node.title.length,2)
    assert.equal(node.help.length,2)
    if (node.inputs.length===0) assert.ok(Object.hasOwn(run(id,{},node.defaultParam),'out'))
    for (const ports of [node.inputs,node.outputs]) {
      assert.equal(new Set(ports.map(port=>port.id)).size,ports.length)
      assert.ok(ports.every(port=>port.label[0] && port.label[1]))
    }
  }
  assert.deepEqual(ops.xor.inputs.map(({id,type})=>[id,type]),[['in','ByteArray'],['key','Int']])
  assert.deepEqual(ops.choose.inputs.map(({id,type})=>[id,type]),[['test','Bool'],['a','ByteArray'],['b','ByteArray']])
  assert.deepEqual(ops.queue.outputs.map(({id,type})=>[id,type]),[['head','Int'],['rest','ByteArray']])
  assert.deepEqual(ops.output.outputs,[])
  assert.equal(ops.output.inputs[0].type,'Any')
  assert.deepEqual(run('output',{in:false}),{})
  fails(()=>run('output'), 'VALUE_TYPE')
})

test('all eight source types parse literals without coercing or evaluating expressions',()=>{
  assert.deepEqual(out('bytes',{},''),[])
  assert.deepEqual(out('bytes',{},' 0, 65,255 '),[0,65,255])
  assert.equal(out('int',{},'-9007199254740991'),Number.MIN_SAFE_INTEGER)
  assert.equal(out('int',{},'-0'),0)
  assert.equal(out('text',{},'  行\n\u0000  '),'  行\n\u0000  ')
  assert.deepEqual(out('bits',{},'0011'),[0,0,1,1])
  assert.deepEqual(out('bits',{},'1,0,1'),[1,0,1])
  assert.deepEqual(out('matrix',{},'[[1,-2,3],[4,5,6]]'),[[1,-2,3],[4,5,6]])
  assert.deepEqual(out('grid',{},'[[0,1],[2,3]]'),[[0,1],[2,3]])
  assert.deepEqual(out('sequence',{},'2,-5,1024'),[2,-5,1024])
  assert.equal(out('bool',{},' false '),false)
  for (const token of ['undefined','Infinity','1e2','0x41','1.1','1+2','']) fails(()=>out('int',{},token),'PARAM_FORMAT')
  fails(()=>out('int',{},'9007199254740992'),'VALUE_RANGE')
  fails(()=>out('bool',{},'1'),'PARAM_FORMAT')
  fails(()=>out('bytes',{},'42, '),'PARAM_FORMAT')
  fails(()=>out('bytes',{},'256'),'VALUE_RANGE')
  fails(()=>out('bytes',{},'-1'),'VALUE_RANGE')
  fails(()=>out('bits',{},'1,2'),'VALUE_RANGE')
  fails(()=>out('matrix',{},'[[1],[2,3]]'),'VALUE_TYPE')
  fails(()=>out('grid',{},'{"x":[0,1]}'),'VALUE_TYPE')
  fails(()=>out('grid',{},'[[0],[false]]'),'VALUE_TYPE')
})

test('ASCII and HEX round-trip without implicit text↔byte conversions',()=>{
  const controlInclusive=Array.from({length:128},(_,i)=>i)
  const allBytes=Array.from({length:256},(_,i)=>i)
  const phrase=out('ascii',{in:[103,103,86,71,34,43,121]})
  assert.equal(phrase,'ggVG"+y')
  assert.equal(out('ascii',{in:out('reverse',{in:[65,66,67]})}),'CBA')
  assert.deepEqual(out('encode-ascii',{in:out('ascii',{in:controlInclusive})}),controlInclusive)
  assert.deepEqual(out('unhex',{in:out('hex',{in:allBytes})}),allBytes)
  assert.equal(out('hex',{in:[0,10,255]}),'000AFF')
  assert.deepEqual(out('unhex',{in:' a0 0B\t00\n'}),[160,11,0])
  assert.deepEqual(out('unhex',{in:''}),[])
  for (const token of ['0','0x00','G0','A A','00 0','AA:FF']) fails(()=>out('unhex',{in:token}),'PARAM_FORMAT')
  fails(()=>out('ascii',{in:[128]}),'VALUE_RANGE')
  fails(()=>out('encode-ascii',{in:'中😀'}),'VALUE_RANGE')
  fails(()=>out('ascii',{in:'ABC'}),'VALUE_TYPE')
  fails(()=>out('reverse',{in:[65]},'fake'),'PARAM_FORMAT')
})

test('byte processing is deterministic and leaves aliased source inputs untouched',()=>{
  const original=Object.freeze([110,2,5,2])
  assert.deepEqual(out('sort',{in:original}),[2,2,5,110])
  assert.deepEqual(out('reverse',{in:original}),[2,5,2,110])
  for (const [param,expected] of [['>2',[110,5]],['<5',[2,2]],['>=5',[110,5]],['<=2',[2,2]],['==5',[5]],['!=2',[110,5]]]) {
    assert.deepEqual(out('filter',{in:original},param),expected)
  }
  assert.deepEqual(out('xor',{in:[255,15,0],key:15}),[240,0,15])
  assert.deepEqual(out('xor',{in:out('xor',{in:original,key:90}),key:90}),original)
  assert.deepEqual(out('concat',{a:[4,5],b:[1,2]}),[4,5,1,2])
  assert.equal(out('checksum',{in:[255,255,2]}),0)
  assert.equal(out('checksum',{in:[]}),0)
  assert.deepEqual(original,[110,2,5,2])
  fails(()=>out('filter',{in:original},'>=2 || true'),'PARAM_FORMAT')
  fails(()=>out('filter',{in:original},'!=256'),'VALUE_RANGE')
  fails(()=>out('xor',{in:original,key:-1}),'VALUE_RANGE')
  fails(()=>out('xor',{in:original,key:256}),'VALUE_RANGE')
  fails(()=>out('xor',{in:original,key:'42'}),'VALUE_TYPE')
  fails(()=>out('reverse',{in:Array(3)}),'VALUE_TYPE')
})

test('byte slices support empty, clipped, and half-open windows',()=>{
  const source={in:[10,20,30,40]}
  assert.deepEqual(out('slice',source,'1:3'),[20,30])
  assert.deepEqual(out('slice',source,' : 1 '),[10])
  assert.deepEqual(out('slice',source,'3:'),[40])
  assert.deepEqual(out('slice',source,':'),[10,20,30,40])
  assert.deepEqual(out('slice',source,'2:20'),[30,40])
  assert.deepEqual(out('slice',source,'10:'),[])
  assert.deepEqual(out('slice',source,'2:2'),[])
  assert.deepEqual(out('slice',{in:[]},'0:2'),[])
  for(const range of ['2','2:1','1:-1','1:2:3','x:2']) fails(()=>out('slice',source,range),'PARAM_FORMAT')
})

test('logic, conditional selection, and two independent queue outputs retain precise types',()=>{
  for(const a of [true,false]) for(const b of [true,false]) {
    assert.equal(out('and',{a,b}),a&&b)
    assert.equal(out('or',{a,b}),a||b)
  }
  assert.equal(out('not',{in:false}),true)
  assert.equal(out('int-equal',{a:8,b:8}),true)
  assert.equal(out('int-equal',{a:8,b:-8}),false)
  const original=Object.freeze([0,3,1])
  assert.deepEqual(run('queue',{in:original}),{head:0,rest:[3,1]})
  assert.deepEqual(run('queue',{in:[]}),{head:-1,rest:[]})
  assert.deepEqual(run('queue',{in:[255]}),{head:255,rest:[]})
  const chosen=out('choose',{test:true,a:original,b:[2]})
  chosen.push(5)
  assert.deepEqual(original,[0,3,1])
  assert.deepEqual(out('choose',{test:false,a:original,b:[2]}),[2])
  fails(()=>out('choose',{test:true,a:[1],b:['2']}),'VALUE_TYPE')
  fails(()=>out('and',{a:false,b:0}),'VALUE_TYPE')
})

test('matrix transpose and MSB-first packing round-trip without aliases',()=>{
  const source=Object.freeze([Object.freeze([1,2,3]),Object.freeze([-4,-5,-6])])
  const transposed=out('transpose',{in:source})
  assert.deepEqual(transposed,[[1,-4],[2,-5],[3,-6]])
  assert.deepEqual(out('transpose',{in:transposed}),source)
  assert.deepEqual(out('transpose',{in:[]}),[])
  transposed[0][0]=100
  assert.equal(source[0][0],1)
  const allBytes=Array.from({length:256},(_,i)=>i)
  assert.deepEqual(out('unpack-bits',{in:[129]}),[1,0,0,0,0,0,0,1])
  assert.deepEqual(out('pack-bits',{in:out('unpack-bits',{in:allBytes})}),allBytes)
  assert.deepEqual(out('pack-bits',{in:[]}),[])
  assert.deepEqual(out('sequence-to-bytes',{in:[0,127,255]}),[0,127,255])
  fails(()=>out('pack-bits',{in:[1,0]}),'VALUE_RANGE')
  fails(()=>out('sequence-to-bytes',{in:[1,257]}),'VALUE_RANGE')
})

test('byte, bit, text, matrix and queue boundaries stay within advertised caps',()=>{
  const full=Array(maxItems).fill(255)
  assert.equal(run('queue',{in:full}).rest.length,maxItems-1)
  assert.equal(out('unpack-bits',{in:full.slice(0,maxItems/8)}).length,maxItems)
  fails(()=>out('unpack-bits',{in:full.slice(0,maxItems/8+1)}),'SIZE_LIMIT')
  fails(()=>out('concat',{a:full,b:[1]}),'SIZE_LIMIT')
  fails(()=>run('queue',{in:Array(maxItems+1).fill(0)}),'SIZE_LIMIT')
  fails(()=>out('bytes',{},'0,'.repeat(maxItems)+'0'),'SIZE_LIMIT')
  fails(()=>out('transpose',{in:Array.from({length:257},()=>[0])}),'SIZE_LIMIT')
  fails(()=>out('text',{},'中'.repeat(Math.floor(maxText/3)+1)),'SIZE_LIMIT')
  assert.equal(out('text',{},'x'.repeat(maxText)).length,maxText)
})
