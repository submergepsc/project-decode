import assert from 'node:assert/strict'
import test from 'node:test'
import { engine, readSpec } from './engine.ts'
import { cellName, dark, isWinning, nearby, parseLights, simulate } from './matrix.ts'
import { view } from './panel.ts'

// Independent exhaustive row chase: pick the first-row mask, then every
// lower-row move is forced. The validator and RREF solver are not reused here.
function chase(board) {
  const result=[]
  for (let first=0;first<32;first++){
    const active=Array.from(board.start,Number)
    const flips=Array(25).fill('0')
    let refused=false
    function act(r,c) {
      const cell=r*5+c
      if(board.sealed.includes(cell)){refused=true;return}
      flips[cell]='1'
      for(let y=0;y<5;y++) for(let x=0;x<5;x++)
        if(Math.abs(r-y)+Math.abs(c-x)<=1)active[y*5+x]^=1
    }
    for(let c=0;c<5;c++)if(first&(1<<c))act(0,c)
    for(let r=1;r<5&&!refused;r++)for(let c=0;c<5;c++)
      if(active[(r-1)*5+c])act(r,c)
    if(!refused&&active.every(value=>value===0))result.push(flips.join(''))
  }
  return result.sort()
}

test('5×5 corner clips, interior flips the cross, and identical presses cancel',()=>{
  assert.deepEqual(nearby(0),[0,1,5])
  assert.equal(nearby(12).length,5)
  assert.deepEqual(nearby(12).slice().sort((a,b)=>a-b),[7,11,12,13,17])
  assert.deepEqual(nearby(4),[4,3,9])
  assert.deepEqual(nearby(25),[])
  const blank={start:dark,sealed:[]}
  assert.equal(simulate(blank,[12,12]),dark)
  assert.equal(simulate(blank,[0,4]),simulate(blank,[4,0]))
  assert.equal(simulate({start:dark,sealed:[1]},[1]),null)
  assert.equal(simulate({start:dark,sealed:[1]},[0])[1],'1','a sealed light is still affected')
})

test('196 seeds are playable, varied and deterministic; every witness matches exhaustive row chase',()=>{
  const seeds=[...Array.from({length:192},(_,i)=>1+i),0x7fffffff,0x80000000,0xfffffffe,0xffffffff]
  const fingerprints=new Set()
  const counted={UNIQUE:0,MULTIPLE:0}
  for(const seed of seeds){
    const spec=engine.generate(seed)
    fingerprints.add(spec)
    assert.equal(engine.generate(seed),spec)
    const board=readSpec(spec)
    assert.ok(board)
    assert.ok(board.start.split('1').length-1>=8)
    const initial=engine.initial(spec)
    assert.equal(engine.isDraft(spec,initial),true)
    assert.notEqual(engine.check(spec,initial),true)
    const answer=engine.solve(spec,()=>false)
    assert.equal(answer.status,seed%2?'UNIQUE':'MULTIPLE')
    counted[answer.status]++
    assert.deepEqual([...answer.witnesses].sort(),chase(board))
    assert.equal(answer.witnesses.length,seed%2?1:4)
    assert.ok(answer.witnesses[0].split('1').length-1>=5)
    for(const witness of answer.witnesses) {
      assert.equal(engine.check(spec,witness),true)
      const reversed=[...witness].flatMap((on,i)=>on==='1'?[i]:[]).reverse()
      assert.equal(isWinning(board,reversed),true)
    }
  }
  assert.equal(counted.UNIQUE,98)
  assert.equal(counted.MULTIPLE,98)
  assert.ok(fingerprints.size>175)
})

test('bad drafts, sealed presses, inconsistent configurations and deadline abort safely',()=>{
  const one=engine.generate(1)
  const sealed=readSpec(one).sealed[0]
  const invalid=dark.slice(0,sealed)+'1'+dark.slice(sealed+1)
  assert.equal(engine.isDraft(one,invalid),false)
  assert.notEqual(engine.check(one,invalid),true)
  assert.notEqual(engine.check('invalid',dark),true)
  for(const bad of ['',dark+'0',dark+'\n','{}','\u0000'.repeat(25)])assert.equal(engine.isDraft(one,bad),false)
  assert.equal(parseLights({start:dark,sealed:Array(1)}),null)
  assert.equal(parseLights({start:dark,sealed:[0,0]}),null)
  assert.equal(parseLights({start:dark,sealed:[25]}),null)
  const impossible=JSON.stringify({start:'1'+dark.slice(1),sealed:[]})
  assert.deepEqual(chase(readSpec(impossible)),[])
  assert.deepEqual(engine.solve(impossible,()=>false),{status:'UNSAT',witnesses:[]})
  assert.deepEqual(engine.solve(one,()=>true),{status:'TIMEOUT',witnesses:[]})
  let call=0
  assert.deepEqual(engine.solve(one,()=>++call===2),{status:'TIMEOUT',witnesses:[]})
  assert.throws(()=>engine.generate(0),/INVALID_SEED/)
})

test('both languages have six hints and H6 names only the valid press switches',()=>{
  const spec=engine.generate(41)
  const witness=engine.solve(spec,()=>false).witnesses[0]
  const hints=view.hints(spec,witness)
  assert.equal(hints.length,6)
  for(const pair of hints) assert.ok(pair[0].length && pair[1].length)
  for(const [i,value] of [...witness].entries()) if(value==='1') {
    assert.ok(hints[5][0].includes(cellName(i)))
    assert.ok(hints[5][1].includes(cellName(i)))
  }
  for(const cell of readSpec(spec).sealed)assert.ok(!hints[5][1].includes(cellName(cell)))
})

test('DOM wiring snapshots the live lights, toggles parity, and does not emit sealed presses',()=>{
  const createElement=tag=>({
    tag,dataset:{},children:[],attributes:{},events:{},
    append(...children){this.children.push(...children)},
    setAttribute(name,value){this.attributes[name]=value},
    addEventListener(name,callback){this.events[name]=callback},
  })
  const prior=globalThis.document
  globalThis.document={createElement}
  try {
    const spec=engine.generate(1)
    const board=readSpec(spec)
    const sealed=board.sealed[0]
    const open=[...Array(25).keys()].find(i=>!board.sealed.includes(i))
    let draft=engine.initial(spec)
    const setDraft=next=>{draft=next}
    const keys=root=>root.children[1].children[0].children.filter(node=>node.tag==='button')
    const initial=view.render({spec,draft,lang:'zh',disabled:false,setDraft})
    assert.equal(keys(initial).length,25)
    assert.equal(keys(initial)[sealed].disabled,true)
    keys(initial)[sealed].events.click()
    assert.equal(draft,dark)
    keys(initial)[open].events.click()
    const next=view.render({spec,draft,lang:'en',disabled:false,setDraft})
    assert.equal(next.dataset.lightsBoard,simulate(board,[open]))
    keys(next)[open].events.click()
    assert.equal(draft,dark)
    const locked=view.render({spec,draft,lang:'en',disabled:true,setDraft})
    assert.ok(keys(locked).every(button=>button.disabled))
    assert.equal(view.render({spec,draft:'corrupt',lang:'en',disabled:false,setDraft}).dataset.lightsBoard,board.start)
  } finally {
    if(prior===undefined)delete globalThis.document
    else globalThis.document=prior
  }
})
