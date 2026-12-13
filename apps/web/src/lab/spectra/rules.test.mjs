import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  captureDeck, captureHz, distance, fires, lines, phaseEnd, readAudio, readKnn,
  readPhase, sampleDeck, spectraRules, writeAudio,
} from './rules.ts'

test('P27: capture frequencies agree with the trace window and only one frame is legal', () => {
  const frequencies = Object.fromEntries(captureDeck.map(capture => [capture.id, captureHz(capture)]))
  assert.deepEqual(frequencies, { S7: 450, J9: 250, K4: 350, Q2: 550 })
  const accepted = []
  const letters = ['L','C','R','K','Y']
  const picks = captureDeck.flatMap(({id}) => letters.map(glyph => [id,glyph]))
  for (const a of picks) for (const b of picks) for (const c of picks) {
    if (new Set([a[0],b[0],c[0]]).size !== 3) continue
    const frame = writeAudio([a,b,c])
    if (spectraRules.P27.check(frame) === true) accepted.push(frame)
  }
  assert.deepEqual(accepted,['K4R|Q2Y|S7L'])
  assert.equal(readAudio('K4R|K4R|S7L'),null)
  assert.match(spectraRules.P27.check('K4R|J9K|S7L')[1],/self-test/)
  assert.match(spectraRules.P27.check('K4R|Q2L|S7L')[1],/socket 2/)
})

test('P32: select the closest distance subset in any input order and vote without weights', () => {
  assert.deepEqual(Object.fromEntries(sampleDeck.map(sample=>[sample.id,distance(sample)])),
    { D9:5,K9:2,R4:1,F2:5,B3:4,P6:2,N8:1,S1:4,L7:2 })
  const ids = sampleDeck.map(({id})=>id)
  const valid = new Set()
  let passes = 0
  for (const first of ids) for (const second of ids) for (const third of ids) {
    const seq = [first,second,third]
    if (new Set(seq).size !== 3) continue
    const mustPass = seq.includes('R4') && seq.includes('N8')
      && seq.some(id=>id==='K9'||id==='P6'||id==='L7')
    assert.notEqual(spectraRules.P32.check(seq.join(',')+'|C'),true)
    assert.equal(spectraRules.P32.check(seq.join(',')+'|V')===true,mustPass)
    if (mustPass) {
      valid.add(seq.slice().sort().join(','))
      passes++
    }
  }
  assert.equal(passes,18)
  assert.deepEqual([...valid].sort(),['K9,N8,R4','L7,N8,R4','N8,P6,R4'])
  assert.equal(readKnn('N8,N8,R4|V'),null)
  assert.equal(readKnn('R4,N8,XX|V'),null)
  assert.match(spectraRules.P32.check('R4,N8,K9|C')[1],/Recount/)
})

test('P33: second full alignment is legal phase-wise but too late, so only the earliest wins', () => {
  const named = [new Set(),new Set(),new Set()]
  for (let value = 1; value <= phaseEnd; value+=4) named[0].add(value)
  for (let value = 2; value <= phaseEnd; value+=5) named[1].add(value)
  for (let value = 3; value <= phaseEnd; value+=6) named[2].add(value)
  const alignments = []
  const accepted = []
  for (let tick=0; tick<=phaseEnd; tick++) {
    const pulse = lines.map(line=>fires(line,tick))
    assert.deepEqual(pulse,named.map(schedule=>schedule.has(tick)))
    if (pulse.every(Boolean)) alignments.push(tick)
    if (spectraRules.P33.check(String(tick))===true) accepted.push(tick)
  }
  assert.deepEqual(alignments,[57,117])
  assert.deepEqual(accepted,[57])
  assert.equal(fires(lines[0],-3),false)
  assert.equal(readPhase('057'),null)
  assert.equal(readPhase('120'),null)
  assert.match(spectraRules.P33.check('117')[1],/earlier/)
})

test('All devices accept an H6 witness, reject incomplete drafts, and reject corrupt strings', () => {
  for (const { initial,solution,check } of Object.values(spectraRules)) {
    assert.notEqual(check(initial),true)
    assert.equal(check(solution),true)
    for (const raw of ['{bad json}','💥','<button>',' '.repeat(4096),solution+'\n']) assert.notEqual(check(raw),true)
  }
  assert.deepEqual(readAudio('--_|--_|--_'),[['--','_'],['--','_'],['--','_']])
  assert.deepEqual(readKnn('|-'),{ids:[],klass:'-'})
})
