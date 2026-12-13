import assert from 'node:assert/strict'
import { test } from 'node:test'
import { routeLinks } from './geometry.ts'

const cards = [{ id: 'A', x: 20, y: 50, width: 144, height: 66 }, { id: 'B', x: 440, y: 50, width: 144, height: 66 }]
const links = [{ id: 'first', from: 'A', to: 'B' }, { id: 'reverse', from: 'B', to: 'A' }, { id: 'third', from: 'A', to: 'B' }]

test('parallel and opposite directed edges stay distinct regardless of list order', () => {
  const routes = routeLinks(cards, links)
  assert.equal(routes.size, 3)
  assert.equal(new Set([...routes.values()].map(route => route.path)).size, 3)
  assert.equal(new Set([...routes.values()].map(route => route.label.y)).size, 3)
  assert.ok(routes.get('first').start.x < routes.get('first').end.x)
  assert.ok(routes.get('reverse').start.x > routes.get('reverse').end.x)
  assert.deepEqual(routeLinks(cards, [...links].reverse()), routes)
})

test('clipped filters omit any relationship that loses an endpoint', () => {
  assert.equal(routeLinks(cards.slice(0, 1), links).size, 0)
  assert.equal(routeLinks(cards, [{ id: 'self', from: 'A', to: 'A' }]).size, 0)
})

test('coincident cards retain finite, individually labelled connectors', () => {
  const points = routeLinks([cards[0], { ...cards[0], id: 'B' }], links)
  assert.equal(points.size, 3)
  for (const route of points.values()) {
    assert.doesNotMatch(route.path, /NaN|Infinity/)
    assert.ok(Number.isFinite(route.label.x) && route.label.y > 116)
  }
  assert.equal(new Set([...points.values()].map(route => route.label.y)).size, 3)
})
