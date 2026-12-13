import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coordinates, findRoute, lengthOf, links, mainLine, pointAt, worldIds } from './map-model.ts'

test('all 15 World IDs are reachable from each other using the drawn conduits', () => {
  assert.equal(worldIds.length, 15)
  const pairs = new Set()
  for (const edge of links) {
    for (let i = 1; i < edge.points.length; i++) {
      const a = edge.points[i - 1].join(',')
      const b = edge.points[i].join(',')
      pairs.add(a + '|' + b)
      pairs.add(b + '|' + a)
    }
  }
  for (const start of worldIds) {
    for (const end of worldIds) {
      const route = findRoute(start, end)
      assert.deepEqual(route[0], coordinates[start])
      assert.deepEqual(route.at(-1), coordinates[end])
      for (let i = 1; i < route.length; i++) {
        assert.ok(pairs.has(route[i - 1].join(',') + '|' + route[i].join(',')))
      }
    }
  }
})

test('the main path connects the required devices in story order', () => {
  const edges = links.filter(edge => edge.main)
  assert.deepEqual(edges.map(edge => edge.a), mainLine.slice(0, -1))
  assert.deepEqual(edges.map(edge => edge.b), mainLine.slice(1))
  for (const edge of edges) assert.equal(lengthOf(findRoute(edge.a, edge.b)), lengthOf(edge.points))
})

test('avatar interpolation is uniform along uneven bends and clamps at endpoints', () => {
  const route = [[0, 0], [3, 0], [3, 9]]
  assert.equal(lengthOf(route), 12)
  assert.deepEqual(pointAt(route, 0.25), [3, 0])
  assert.deepEqual(pointAt(route, 0.5), [3, 3])
  assert.deepEqual(pointAt(route, -1), [0, 0])
  assert.deepEqual(pointAt(route, 2), [3, 9])
  assert.deepEqual(pointAt([[1, 5]], 0.9), [1, 5])
  assert.equal(pointAt([], 0.5), undefined)
})
