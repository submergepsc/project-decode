import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  affected, alternateWitness, clueMatches, columns, emptyMask, emptyPlan, fromPresses,
  initialBoard, loomRule, reachableBoard, readLoom, rows, runs, targetAfter, witness,
} from './rules.ts'

const one = ['01001','10010','00010','10001','00110'].join('')
const two = ['10001','01010','00010','10001','00110'].join('')
const unreachablePattern = ['10010','01010','00001','10100','00011'].join('')
const draft = (indices,notes=emptyPlan)=>fromPresses(indices)+'|'+notes

test('P37: a center toggles exactly the orthogonal cross, a corner clips, and two presses cancel',()=>{
  assert.deepEqual(affected(12),[7,11,12,13,17])
  assert.deepEqual(affected(0),[0,1,5])
  assert.deepEqual(affected(24),[19,23,24])
  assert.deepEqual(affected(1.2),[])
  assert.deepEqual(affected(25),[])
  const afterCorner=targetAfter(fromPresses([0]))
  assert.deepEqual([...afterCorner].flatMap((bit,i)=>bit!==initialBoard[i]?[i]:[]),[0,1,5])
  assert.equal(targetAfter(fromPresses([0,0,24,24])),initialBoard)
  assert.equal(targetAfter(fromPresses([12,0])),targetAfter(fromPresses([0,12])))
})

test('P37: exact black runs differ from simple cell totals and sketch unknowns are not evidence',()=>{
  assert.deepEqual(runs('01110'),[3])
  assert.deepEqual(runs('11010'),[2,1])
  assert.deepEqual(runs('10110'),[1,2])
  assert.deepEqual(runs('00000'),[])
  assert.deepEqual(clueMatches(emptyPlan),{rows:Array(5).fill('open'),columns:Array(5).fill('open')})
  assert.ok(clueMatches(one).rows.every(value=>value==='match'))
  assert.ok([...clueMatches(unreachablePattern).rows,...clueMatches(unreachablePattern).columns].every(value=>value==='match'))
  assert.equal(reachableBoard(unreachablePattern),false)
  assert.notEqual(loomRule.check(emptyMask+'|'+unreachablePattern),true)
})

test('P37: enumerate all nonogram completions and independently classify reachability by null masks',()=>{
  const linePatterns=Array.from({length:32},(_,i)=>i.toString(2).padStart(5,'0'))
  const exactRuns=line=>Array.from(line.matchAll(/1+/g),match=>match[0].length)
  const matches=(a,b)=>exactRuns(a).join(',')===b.join(',')
  const nullMasks=[
    ['01110','10101','11011','10101','01110'].join(''),
    ['10101','10101','00000','10101','10101'].join(''),
  ]
  // Orthogonality must hold for every legal elementary move, for both masks.
  for (const pattern of nullMasks) {
    for (let i=0;i<25;i++) {
      const row=Math.floor(i/5),col=i%5
      const maskSum = [...pattern].reduce((sum,bit,j)=>
        Math.abs(Math.floor(j/5)-row)+Math.abs(j%5-col)<=1?sum+Number(bit):sum,0)
      assert.equal(maskSum%2,0)
    }
  }
  let candidates=0
  const reachable=[]
  function walk(draft) {
    if (draft.length===25){
      if(!columns.every((clue,c)=>matches([...Array(5)].map((_,r)=>draft[r*5+c]).join(''),clue)))return
      candidates++
      const obeys = nullMasks.every(pattern=>[...pattern].reduce((sum,on,i)=>on==='1' && draft[i]!==initialBoard[i] ? sum+1 : sum,0)%2===0)
      assert.equal(reachableBoard(draft),obeys)
      if(obeys)reachable.push(draft)
      return
    }
    const clue=rows[draft.length/5]
    for(const line of linePatterns)if(matches(line,clue))walk(draft+line)
  }
  walk('')
  assert.equal(candidates,6)
  assert.deepEqual(reachable.sort(),[one,two].sort())
})

test('P37: both legal terminal patterns and cancellation-equivalent routes are accepted',()=>{
  assert.equal(targetAfter(fromPresses(witness)),one)
  assert.equal(targetAfter(fromPresses(alternateWitness)),two)
  assert.equal(loomRule.check(draft(witness)),true)
  assert.equal(loomRule.check(draft(alternateWitness)),true)
  assert.equal(loomRule.check(draft([12,12,...alternateWitness].reverse())),true)
  assert.notEqual(loomRule.check(draft(witness.slice(1))),true)
})

test('P37: pasted boards and malformed drafts cannot bypass legal moves; H6 preserves valid sketch',()=>{
  for (const bad of ['',one,one+'\n','{"presses":"0"}',emptyMask+'|bad',loomRule.solution+'\n']) {
    assert.equal(readLoom(bad),null)
    assert.notEqual(loomRule.check(bad),true)
  }
  assert.notEqual(loomRule.check(loomRule.initial),true)
  assert.equal(loomRule.check(loomRule.solution),true)
  const assisted=loomRule.assistDraft(draft([2,8],unreachablePattern))
  assert.equal(readLoom(assisted).notes,unreachablePattern)
  assert.equal(loomRule.check(assisted),true)
  assert.equal(loomRule.assistDraft('bad'),loomRule.solution)
})
