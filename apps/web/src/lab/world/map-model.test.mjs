import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  coordinates, findRoute, isMain, labIds, lengthOf, links, mainLine, mapWidth, observationZone, pointAt,
} from './map-model.ts'

test('all 10 stations are connected via drawn corridor segments', () => {
  assert.equal(labIds.length, 10)
  const segments = new Set()
  for (const edge of links) {
    for (let i = 1; i < edge.points.length; i++) {
      const a = edge.points[i - 1].join(',')
      const b = edge.points[i].join(',')
      segments.add(a + '|' + b)
      segments.add(b + '|' + a)
    }
  }
  for (const start of labIds) {
    for (const end of labIds) {
      const path = findRoute(start, end)
      assert.deepEqual(path[0], coordinates[start])
      assert.deepEqual(path.at(-1), coordinates[end])
      for (let i = 1; i < path.length; i++) {
        assert.ok(segments.has(path[i - 1].join(',') + '|' + path[i].join(',')))
      }
    }
  }
})

test('restricted chambers cannot be traversed and the main path clears checkpoints in order', () => {
  for (const stage of [0, 1, 2]) {
    const filter = id => observationZone[id] <= stage
    for (const id of labIds) assert.equal(findRoute('P26', id, filter).length > 0, filter(id))
  }
  assert.deepEqual(findRoute('P26', 'P35', id => id !== 'P30'), [])
  const doors = links.filter(link => link.main)
  assert.deepEqual(doors.map(link => link.a), mainLine.slice(0, -1))
  assert.deepEqual(doors.map(link => link.b), mainLine.slice(1))
  for (const door of doors) assert.equal(lengthOf(findRoute(door.a, door.b)), lengthOf(door.points))
})

test('analyst marker interpolates by distance and stops at the intended node', () => {
  const path = [[0, 0], [3, 0], [3, 9]]
  assert.equal(lengthOf(path), 12)
  assert.deepEqual(pointAt(path, .25), [3, 0])
  assert.deepEqual(pointAt(path, .5), [3, 3])
  assert.deepEqual(pointAt(path, -1), [0, 0])
  assert.deepEqual(pointAt(path, 2), [3, 9])
  assert.equal(pointAt([], .4), undefined)
})

test('map anchors leave room for full-width bilingual plaques at desktop map widths', () => {
  for (const width of [850, 1412]) {
    const scale = width / mapWidth
    const plaqueWidth = Math.min(width * .2, 236)
    const rects = labIds.map(id => {
      const [x, y] = coordinates[id].map(pos => pos * scale)
      const port = isMain(id) ? Math.min(44, Math.max(29, width * .035)) :
        Math.min(36, Math.max(24, width * .028))
      const left = id === 'P35' ? x + port / 2 - plaqueWidth : x - port / 2
      // Reserve space for a wrapped two-line label as well as the port.
      const height = Math.max(39, port, Math.min(15, width * .0107) * 2 * 1.15 + 8)
      return { id, x1: left, x2: left + plaqueWidth, y1: y - height / 2, y2: y + height / 2 }
    })
    for (const [i, a] of rects.entries()) {
      assert.ok(a.x1 >= 0 && a.x2 <= width, a.id + ' extends beyond the map')
      for (const b of rects.slice(i + 1)) {
        assert.ok(a.x1 >= b.x2 || b.x1 >= a.x2 || a.y1 >= b.y2 || b.y1 >= a.y2, a.id + '/' + b.id)
      }
    }
  }
})
