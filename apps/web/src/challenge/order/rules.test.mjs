import assert from 'node:assert/strict'
import { test } from 'node:test'
import { engine, parseGraph } from './engine.ts'
import { view } from './panel.ts'
import { admit } from '../gate/index.ts'

const quiet = () => false

function independentlyCount({ nodes, edges }) {
  // The reference removes graph edges rather than applying solver bitmasks.
  function visit(left, remaining) {
    if (!left.length) return 1
    let count = 0
    for (const next of left.filter(id => !remaining.some(edge => edge[1] === id))) {
      count += visit(left.filter(id => id !== next), remaining.filter(edge => edge[0] !== next))
    }
    return count
  }
  return visit(nodes, edges)
}

test('512 full-domain seeds are deterministic, nontrivial and match independent solution counts', () => {
  const specs = new Set()
  const sizes = new Set()
  const statuses = new Set()
  for (let i = 0; i < 512; i++) {
    const seed = Math.imul(i + 1, 0x9e3779b9) >>> 0
    const spec = engine.generate(seed)
    assert.equal(engine.generate(seed), spec)
    specs.add(spec)
    const graph = parseGraph(spec)
    assert.ok(graph)
    sizes.add(graph.nodes.length)
    assert.ok(graph.edges.length >= graph.nodes.length - 1)
    assert.ok(graph.edges.length < graph.nodes.length * (graph.nodes.length - 1) / 2)
    const expected = independentlyCount(graph)
    assert.ok(expected > 0)
    const solved = engine.solve(spec, quiet)
    assert.equal(solved.status, expected > 1 ? 'MULTIPLE' : 'UNIQUE')
    statuses.add(solved.status)
    assert.equal(new Set(solved.witnesses).size, Math.min(expected, 2))
    for (const witness of solved.witnesses) {
      assert.equal(engine.isDraft(spec, witness), true)
      assert.equal(engine.check(spec, witness), true)
    }
    const gate = admit(engine, seed, 2000)
    assert.equal(gate.ok, true)
    assert.equal(gate.status, solved.status)
    assert.notEqual(engine.check(spec, engine.initial(spec)), true)
  }
  assert.deepEqual(sizes, new Set([7, 8]))
  assert.deepEqual(statuses, new Set(['UNIQUE', 'MULTIPLE']))
  assert.ok(specs.size >= 500)
})

test('validator rejects reversed, incomplete and malformed drafts', () => {
  const spec = engine.generate(0xffffffff)
  const [first] = engine.solve(spec, quiet).witnesses
  assert.ok(first)
  assert.notEqual(engine.check(spec, [...first].reverse().join('')), true)
  assert.notEqual(engine.check(spec, first.slice(0, -1)), true)
  for (const invalid of ['AA', 'Q', 'A\n', 'A'.repeat(4096)]) {
    assert.equal(engine.isDraft(spec, invalid), false)
    assert.notEqual(engine.check(spec, invalid), true)
  }
  assert.equal(engine.isDraft(spec, 'ABC'), true)
  assert.equal(engine.isDraft('{"nodes":[]}', ''), false)
})

test('timeout, malformed spec and a genuine cycle cannot yield a solved classification', () => {
  const graph = parseGraph(engine.generate(20261212))
  const [a, b] = graph.edges[0]
  const cyclic = JSON.stringify({ ...graph, edges: [...graph.edges, [b, a]] })
  assert.deepEqual(engine.solve(cyclic, quiet), { status: 'UNSAT', witnesses: [] })
  assert.deepEqual(engine.solve('???', quiet), { status: 'UNKNOWN', witnesses: [] })
  let checks = 0
  assert.deepEqual(engine.solve(engine.generate(1), () => ++checks > 3), { status: 'TIMEOUT', witnesses: [] })
  for (const invalid of [0, -1, 2 ** 32, 1.1, NaN]) assert.throws(() => engine.generate(invalid), /INVALID_SEED/)
  for (const endpoint of [1, 0xffffffff]) assert.notEqual(engine.solve(engine.generate(endpoint), quiet).status, 'UNSAT')
})

test('each generated witness has six bilingual hints with the actual sequence at H6', () => {
  const spec = engine.generate(4001193935)
  const [solution] = engine.solve(spec, quiet).witnesses
  const hints = view.hints(spec, solution)
  assert.equal(hints.length, 6)
  for (const [zh, en] of hints) assert.ok(zh.length && en.length)
  assert.ok(hints[5][1].includes([...solution].join(' → ')))
})
