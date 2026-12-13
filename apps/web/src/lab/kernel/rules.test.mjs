import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  chainArchive, chainCards, chainDraft, chainInitial, chainSolution, checkChain, checkRoute,
  fitCard, inExampleSubnet, packets, placePort, routeArchive, routeCards, routeDraft,
  routeInitial, routeSolution, stages, winningPort,
} from './rules.ts'

test('P26 validates subnet boundaries and rejects malformed tabletop coordinates', () => {
  assert.equal(inExampleSubnet(1, 0, 30), true)
  assert.equal(inExampleSubnet(4, 0, 30), false)
  assert.equal(inExampleSubnet(31, 24, 29), true)
  assert.equal(inExampleSubnet(32, 24, 29), false)
  assert.equal(inExampleSubnet(32, 32, 32), true)
  for (const tuple of [[-1, 0, 30], [2.5, 0, 30], [256, 0, 30], [0, 0, 23], [0, 0, 33], [4, 1, 30]]) {
    assert.equal(inExampleSubnet(...tuple), false, tuple.join('/'))
  }
})

test('P26 evaluates longest prefix over all printed routes and accepts exactly one complete draft', () => {
  const ports = routeCards.map(card => card.port)
  const winners = []
  for (const a of ports) for (const b of ports) for (const c of ports) {
    const draft = a + b + c
    if (checkRoute(draft) === true) winners.push(draft)
  }
  assert.deepEqual(winners, [routeSolution])
  assert.deepEqual(packets.map(packet => winningPort(packet.last)), ['N', 'V', 'S'])
  assert.match(checkRoute('KVS')[1], /more specific/)
  assert.match(checkRoute('NVK')[1], /outside/)
  assert.equal(winningPort(220), null)
  assert.ok(routeArchive.every(line => line.includes('Relay') && line.includes('V')))
})

test('P26 draft stores player assignments, repairs any malformed replay and never queues network work', () => {
  const a = placePort(routeInitial, 'A', 'N')
  const b = placePort(a, 'C', 'S')
  const c = placePort(b, 'B', 'V')
  assert.deepEqual([a, b, c, placePort(c, 'A', '.')], ['N..', 'N.S', 'NVS', '.VS'])
  assert.equal(placePort(c, 'unknown', 'N'), c)
  for (const raw of ['NVS\n', 'NZS', '\u0000', 'a'.repeat(1_000)]) {
    assert.equal(routeDraft(raw), routeInitial)
    assert.notEqual(checkRoute(raw), true)
  }
})

test('P30 accepts both legal IR arrangements across all phase-matched card combinations', () => {
  const collect = (index, draft) => index === stages.length ? [draft] : chainCards
    .filter(card => card.phase === stages[index].id)
    .flatMap(card => collect(index + 1, draft + card.id))
  const accepted = collect(0, '').filter(draft => checkChain(draft) === true)
  assert.deepEqual(accepted.sort(), [chainSolution, 'LATJO'])
  assert.match(checkChain('LBUIW')[1], /multiply node/i)
  assert.match(checkChain('LATUW')[1], /product first/i)
  assert.match(checkChain('LATIO'.slice(0, 4) + 'W')[1], /integer output/i)
  assert.match(checkChain('ALTIO')[1], /another stage/i)
  assert.equal(2 + 3 * 4, 14)
  assert.ok(chainArchive.every(line => line.includes('14')))
})

test('P30 cards are finite static records and the draft handles moving, clearing and invalid state', () => {
  const snapshots = stages.reduce((steps, stage, i) => [...steps, fitCard(steps.at(-1), stage.id, chainSolution[i])], [chainInitial])
  assert.deepEqual(snapshots, ['.....', 'L....', 'LA...', 'LAT..', 'LATI.', 'LATIO'])
  assert.equal(fitCard(chainSolution, 'out', 'L'), '.ATIL')
  assert.equal(fitCard(chainSolution, 'out', '.'), 'LATI.')
  assert.equal(fitCard(chainSolution, 'out', 'nonexistent'), chainSolution)
  for (const raw of ['LATIO\n', 'LATII', 'LAT🍵', '<script>', 'L'.repeat(1_000)]) {
    assert.equal(chainDraft(raw), chainInitial)
    assert.notEqual(checkChain(raw), true)
  }
})
