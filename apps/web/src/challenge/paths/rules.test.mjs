import assert from 'node:assert/strict'
import { test } from 'node:test'
import { attempt, engine, readBoard, readDraft } from './engine.ts'
import { view } from './panel.ts'

test('seeded boards vary in stride, obstacles, geometry, relays and exact jump count', () => {
  const distinct = new Set()
  const lengths = new Set()
  const classifications = new Set()
  for (const seed of [...Array.from({length:512}, (_, i) => i + 1), 0x80000000, 0xffffffff, 20261212]) {
    const spec = engine.generate(seed)
    assert.equal(spec, engine.generate(seed))
    distinct.add(spec)
    const board = readBoard(spec)
    assert.ok(board, 'unreadable seed: ' + seed)
    lengths.add(board.steps)
    assert.equal(engine.isDraft(spec, engine.initial(spec)), true)
    assert.notEqual(engine.check(spec, engine.initial(spec)), true)
    const result = engine.solve(spec, () => false)
    classifications.add(result.status)
    assert.ok(result.status === 'UNIQUE' || result.status === 'MULTIPLE', 'unclassified seed: ' + seed)
    assert.equal(result.witnesses.length, result.status === 'UNIQUE' ? 1 : 2)
    assert.equal(new Set(result.witnesses).size, result.witnesses.length)
    for (const witness of result.witnesses) {
      assert.equal(engine.check(spec,witness), true)
      assert.equal(readDraft(board,witness).length, board.steps + 1)
    }
  }
  assert.ok(distinct.size > 500)
  assert.deepEqual([...lengths].sort(), [6,7,8])
  assert.deepEqual([...classifications].sort(), ['MULTIPLE', 'UNIQUE'])
})

test('independent coordinate enumeration corroborates the solver classification', () => {
  for (let seed = 1; seed <= 48; seed++) {
    const spec = engine.generate(seed)
    const b = readBoard(spec)
    const count = (path = [b.start]) => {
      if (path.length === b.steps + 1) {
        return Number(path.at(-1) === b.finish && path.indexOf(b.relayA) > 0 &&
          path.indexOf(b.relayB) > path.indexOf(b.relayA))
      }
      if (path.at(-1) === b.finish) return 0
      const from = path.at(-1)
      let total = 0
      for (let to = 0; to < 25; to++) {
        if (!b.tiles[to] || path.includes(to)) continue
        const x = Math.abs(from % 5 - to % 5)
        const y = Math.abs((from/5|0) - (to/5|0))
        if (x * y === 0 && x + y === b.tiles[from]) total += count([...path, to])
      }
      return total
    }
    assert.equal(engine.solve(spec,() => false).status, count() === 1 ? 'UNIQUE' : 'MULTIPLE')
  }
})

test('validating routes allows crossing walls and old tiles but not landing on them', () => {
  const tiles = Array(25).fill(0)
  for (const [index,stride] of [[0,2],[2,1],[7,2],[17,1],[16,2],[18,1],[13,1]]) tiles[index]=stride
  const spec=JSON.stringify({tiles,start:0,finish:13,relayA:7,relayB:16,steps:6})
  const b=readBoard(spec)
  assert.equal(attempt(b,[0],2),true)
  for(const bad of ['1','6','2,0','2,7,17,16,17','13','2,7,17,16,18','02','2\n']){
    assert.notEqual(engine.check(spec,bad),true)
  }
  assert.equal(engine.check(spec,'2,7,17,16,18,13'),true)
  assert.deepEqual(engine.solve(spec,() => false),{status:'UNIQUE',witnesses:['2,7,17,16,18,13']})
})

test('malformed, unreachable, and expired work are not publishable', () => {
  assert.throws(()=>engine.generate(0),RangeError)
  assert.equal(engine.solve('{}',()=>false).status,'UNKNOWN')
  assert.equal(engine.isDraft('{}',''), false)
  const tiles = Array(25).fill(0)
  for(const i of [0,6,18,24]) tiles[i]=1
  const disconnected=JSON.stringify({tiles,start:0,relayA:6,relayB:18,finish:24,steps:6})
  assert.deepEqual(engine.solve(disconnected,() => false),{status:'UNSAT',witnesses:[]})
  let visited=0
  assert.deepEqual(engine.solve(engine.generate(742),() => ++visited >= 3),{status:'TIMEOUT',witnesses:[]})
})

test('six bilingual hints and controlled grid operations support a complete route', () => {
  const seed=7042
  const spec=engine.generate(seed)
  const proof=engine.solve(spec,() => false).witnesses[0]
  const hints=view.hints(spec,proof)
  assert.equal(hints.length,6)
  assert.ok(hints.every(pair=>pair.length===2 && pair.every(text=>typeof text==='string' && text.length>0)))

  class Element {
    dataset={}
    children=[]
    listeners={}
    append(...nodes) { this.children.push(...nodes) }
    setAttribute(name,value) { this[name]=value }
    addEventListener(name,fn) { this.listeners[name]=fn }
  }
  function lookup(el,id) {
    if(el.dataset.pathCell===id) return el
    for(const child of el.children){ const match=lookup(child,id); if(match) return match }
  }
  globalThis.document={createElement:()=>new Element()}
  try {
    let draft='this is damaged'
    for(const cell of proof.split(',')){
      const panel=view.render({spec,draft,lang:'en',disabled:false,setDraft:value=>{draft=value}})
      const tile=lookup(panel,cell)
      assert.ok(tile && !tile.disabled)
      tile.listeners.click()
    }
    assert.equal(draft,proof)
    assert.equal(engine.check(spec,draft),true)
  } finally { delete globalThis.document }
})
