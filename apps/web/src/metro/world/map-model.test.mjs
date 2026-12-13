import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  coordinates, district, findRoute, lengthOf, links, mainLine, metroIds, pointAt,
} from './map-model.ts'

test('all 10 stations connect to each other along visible segments', () => {
  const segments = new Set()
  for (const edge of links) {
    for (let i = 1; i < edge.points.length; i++) {
      const a = edge.points[i - 1].join(',')
      const b = edge.points[i].join(',')
      segments.add(a + '|' + b)
      segments.add(b + '|' + a)
    }
  }
  assert.equal(metroIds.length, 10)
  for (const start of metroIds) {
    for (const end of metroIds) {
      const path = findRoute(start, end)
      assert.deepEqual(path[0], coordinates[start])
      assert.deepEqual(path.at(-1), coordinates[end])
      for (let i = 1; i < path.length; i++) {
        assert.ok(segments.has(path[i - 1].join(',') + '|' + path[i].join(',')))
      }
    }
  }
})

test('route permissions satisfy R02 checkpoints, and locked devices cannot be entered or routed through', () => {
  for (const stage of [0, 1, 2]) {
    for (const id of metroIds) {
      const path = findRoute('P16', id, candidate => district[candidate] <= stage)
      assert.equal(path.length > 0, district[id] <= stage)
    }
  }
  const noGate = id => id !== 'P20'
  assert.deepEqual(findRoute('P16', 'P25', noGate), [])
  const edges = links.filter(link => link.main)
  assert.deepEqual(edges.map(link => link.a), mainLine.slice(0, -1))
  assert.deepEqual(edges.map(link => link.b), mainLine.slice(1))
  for (const edge of edges) assert.equal(lengthOf(findRoute(edge.a, edge.b)), lengthOf(edge.points))
})

test('cart interpolation is distance weighted and clamps at both ends', () => {
  const path = [[0, 0], [5, 0], [5, 15]]
  assert.equal(lengthOf(path), 20)
  assert.deepEqual(pointAt(path, .25), [5, 0])
  assert.deepEqual(pointAt(path, .5), [5, 5])
  assert.deepEqual(pointAt(path, -1), [0, 0])
  assert.deepEqual(pointAt(path, 2), [5, 15])
  assert.equal(pointAt([], .5), undefined)
})
