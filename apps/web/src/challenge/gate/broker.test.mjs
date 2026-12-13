import test from 'node:test'
import assert from 'node:assert/strict'
import { request } from './broker.ts'
const result={ok:true,status:'UNIQUE',spec:'spec',initial:'',solution:'abc'}
function fake() {
  return { stops:0, terminate(){this.stops++}, postMessage(message){this.message=message} }
}
test('admission terminates exactly once and cancellation suppresses late arrivals',async()=>{
  const a=fake(),b=fake()
  const first=request(()=>a,'order',1)
  const next=request(()=>b,'paths',2)
  first.cancel()
  a.onmessage({data:result})
  b.onmessage({data:result})
  next.cancel()
  assert.deepEqual(b.message,{id:'paths',seed:2})
  assert.deepEqual(await first.pending,{ok:false,reason:'UNKNOWN'})
  assert.deepEqual(await next.pending,result)
  assert.equal(a.stops,1)
  assert.equal(b.stops,1)
})
test('deadline kills an unresponsive solver; crashes and incomplete proofs fail closed', async()=>{
  const a=fake()
  assert.deepEqual(await request(()=>a,'order',1,8).pending,{ok:false,reason:'TIMEOUT'})
  assert.equal(a.stops,1)
  const invalid={ok:false,reason:'INVALID'}
  for(const data of [null,{...result,status:'SAT'},{...result,solution:undefined}]) {
    const b=fake(), ticket=request(()=>b,'lights',19)
    b.onmessage({data})
    assert.deepEqual(await ticket.pending, invalid)
    assert.equal(b.stops,1)
  }
  assert.deepEqual(await request(()=>{throw Error('no worker')},'paths',3).pending,invalid)
})
test('transport failures stop the worker and never promote late messages',async()=>{
  for(const kind of ['onerror','onmessageerror']){
    const worker=fake(),ticket=request(()=>worker,'lights',7)
    worker[kind]({preventDefault(){}})
    worker.onmessage({data:result})
    assert.deepEqual(await ticket.pending,{ok:false,reason:'INVALID'})
    assert.equal(worker.stops,1)
  }
})
test('rejections survive transport, zero budget beats an apparently valid response',async()=>{
  for(const reason of ['TIMEOUT','UNSAT','UNKNOWN','INVALID']){
    const worker=fake(),ticket=request(()=>worker,'order',42)
    const rejection={ok:false,reason}
    worker.onmessage({data:rejection})
    assert.deepEqual(await ticket.pending,rejection)
  }
  const worker=fake(),ticket=request(()=>worker,'lights',11,0)
  worker.onmessage({data:result})
  assert.deepEqual(await ticket.pending,{ok:false,reason:'TIMEOUT'})
  assert.equal(worker.stops,1)
})
