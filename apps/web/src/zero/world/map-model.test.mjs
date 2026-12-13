import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coordinates, findRoute, links, mainId, mapWidth, pointAt, zeroIds } from './map-model.ts'
import { endingTrace, traceFromCount } from './ending.ts'

test('all five vaults are connected by drawn segments and correct endpoints', () => {
  const segments = new Set()
  assert.equal(zeroIds.length, 5)
  for (const edge of links) {
    for (let i = 1; i < edge.points.length; i++) {
      const a = edge.points[i - 1].join(',')
      const b = edge.points[i].join(',')
      segments.add(a + '|' + b)
      segments.add(b + '|' + a)
    }
  }
  for (const a of zeroIds) for (const b of zeroIds) {
    const path = findRoute(a, b)
    assert.deepEqual(path[0], coordinates[a])
    assert.deepEqual(path.at(-1), coordinates[b])
    for (let i = 1; i < path.length; i++) assert.ok(segments.has(path[i - 1].join(',') + '|' + path[i].join(',')))
  }
})

test('all four challenge vaults can be visited without the main chamber', () => {
  const optional = zeroIds.filter(id => id !== mainId)
  const accessible = id => id !== mainId
  for (const a of optional) {
    assert.ok(findRoute(mainId, a).length > 0)
    for (const b of optional) assert.ok(findRoute(a, b, accessible).length > 0)
    assert.deepEqual(findRoute(a, mainId, accessible), [])
  }
})

test('avatar motion handles bends, start and arrival', () => {
  const path = [[0, 0], [4, 0], [4, 12]]
  assert.deepEqual(pointAt(path, -1), [0, 0])
  assert.deepEqual(pointAt(path, .25), [4, 0])
  assert.deepEqual(pointAt(path, .5), [4, 4])
  assert.deepEqual(pointAt(path, 2), [4, 12])
  assert.equal(pointAt([], .8), undefined)
})

test('the disclosed optional thresholds agree with the ending for both methods of clearing', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(traceFromCount),
    ['baseline', 'corroborated', 'corroborated', 'corroborated', 'complete'])
  for (let optional = 0; optional <= 4; optional++) {
    assert.deepEqual(endingTrace(1, optional), { count: optional, trace: traceFromCount(optional) })
    assert.deepEqual(endingTrace(optional, 1), endingTrace(1, optional))
  }
})

test('worst-case two-line labels remain separated and within desktop map bounds', () => {
  for (const w of [850, 1412]) {
    const max = Math.min(240, w * .2)
    const size = w / mapWidth
    const boxes = zeroIds.map(id => {
      const [x, y] = coordinates[id].map(c => c * size)
      const rightSide = id === 'P39' || id === 'P40'
      const halfPort = id === 'P36' ? 23 : 16
      const a = rightSide ? x - max + halfPort : x - halfPort
      return { a, b: a + max, c: y - 24, d: y + 24 }
    })
    for (const [i, a] of boxes.entries()) {
      assert.ok(a.a >= 0 && a.b <= w)
      for (const b of boxes.slice(i + 1)) assert.ok(a.a >= b.b || b.a >= a.b || a.c >= b.d || b.c >= a.d)
    }
  }
})
