import assert from 'node:assert/strict'
import test from 'node:test'
import {
  connect, exportGraph, graphLimits, parseGraph, planExecution, runGraph, validateDraft, validateGraph,
} from './index.ts'
import { ops } from '../ops/index.ts'

const node = (id, type, param = '') => ({ id, type, x: 100, y: 80, param })
const edge = (fromNode, toNode, toPort = 'in', fromPort = 'out') => ({ fromNode, fromPort, toNode, toPort })
const graph = (nodes = [], edges = [], outputs = []) => ({ nodes, edges, outputs })
const sample = () => graph(
  [node('sourceA', 'bytes', '65,66,67'), node('reverseA', 'reverse'), node('asciiA', 'ascii'), node('sinkA', 'output')],
  [edge('sourceA', 'reverseA'), edge('reverseA', 'asciiA'), edge('asciiA', 'sinkA')],
  ['sinkA'],
)
function expectFailure(result, code) {
  assert.equal(result.ok, false)
  assert.equal(result.code, code)
  assert.equal(result.message.length, 2)
  for (const message of result.message) assert.ok(message.length > 0)
}

test('a strictly structured but incomplete draft can import, edit and export', () => {
  const initial = graph([node('n1', 'bytes', '65,66'), node('n2', 'output')], [], ['n2'])
  assert.deepEqual(parseGraph(exportGraph(initial)), { ok: true, value: initial })
  const empty = graph()
  assert.deepEqual(parseGraph(' { "nodes":[] , "edges":[],"outputs":[] } '), { ok: true, value: empty })
  expectFailure(validateGraph(empty), 'MISSING_OUTPUT')
  expectFailure(validateGraph(initial), 'OUTPUT_NOT_CONNECTED')
  const extended = connect(initial, edge('n1', 'n2'))
  assert.ok(extended.ok)
  assert.equal(initial.edges.length, 0)
  assert.deepEqual(runGraph(extended.value).value.outputs, [[65, 66]])
})

test('JSON import rejects duplicate keys, unknown keys, parser errors and oversized files', () => {
  const escapedKey = String.raw`"\u006eodes"`
  for (const raw of [
    '{"nodes":[],"edges":[],"outputs":[],"nodes":[]}',
    '{"nodes":[], "edges":[], "outputs":[], "extra":1}',
    '{"nodes":[],' + escapedKey + ':[],"edges":[],"outputs":[]}',
    '{"nodes":[{"id":"n1","id":"n2","type":"int","x":0,"y":0,"param":"1"}],"edges":[],"outputs":[]}',
    '{"nodes":[],"edges":[],"outputs":[],}', '[]', 'null', '', '{}\u0000',
  ]) expectFailure(parseGraph(raw), 'FORMAT')
  expectFailure(parseGraph(' '.repeat(graphLimits.textBytes + 1)), 'SIZE')
  expectFailure(parseGraph('['.repeat(35) + '0' + ']'.repeat(35)), 'SIZE')
  const valid = graph([node('txt1', 'text', '"quoted", {} [] : \\n 中文')])
  assert.deepEqual(parseGraph(exportGraph(valid)), { ok: true, value: valid })
})

test('runtime shape inspection rejects accessors, invalid coordinates, IDs and unsafe structural keys', () => {
  let touched = false
  const data = {
    get nodes() { touched = true; return [] },
    edges: [], outputs: [],
  }
  expectFailure(validateDraft(data), 'FORMAT')
  assert.equal(touched, false)
  for (const entry of [
    node('toString', 'text'), node('constructor', 'text'), node('__proto__', 'text'), node('x\n', 'text'), node('9bad', 'text'),
    { ...node('x', 'text'), x: -1 }, { ...node('x', 'text'), y: 2001 }, { ...node('x', 'text'), x: Infinity },
    { ...node('x', 'text'), y: '10' }, { ...node('x', 'text'), extra: 1 },
    { ...node('x', 'text'), param: true },
  ]) expectFailure(validateDraft(graph([entry])), 'FORMAT')
  expectFailure(validateDraft(graph([node('a', 'text'), node('a', 'text')])), 'DUPLICATE_NODE')
  expectFailure(validateDraft(graph([node('a', 'notAnOp')])), 'UNKNOWN_TYPE')
  expectFailure(validateDraft(graph([node('a', 'reverse', 'no parameter')])), 'PARAM')
  expectFailure(parseGraph('{"nodes":[],"edges":[],"outputs":[],"constructor":null}'), 'FORMAT')
})

test('100-node / 200-edge caps and one registered entry per output are enforced', () => {
  expectFailure(validateDraft(graph(Array.from({ length: 101 }, (_, i) => node('n' + i, 'int', '1')))), 'SIZE')
  expectFailure(validateDraft(graph([], Array(201).fill(edge('a', 'b')))), 'SIZE')
  expectFailure(validateDraft(graph([node('a', 'int', '1')], [], ['a'])), 'OUTPUT')
  expectFailure(validateDraft(graph([node('out1', 'output')], [], ['out1', 'out1'])), 'OUTPUT')
  assert.throws(() => exportGraph(graph([node('a', 'notAnOp')])), /Unknown node type/)
})

test('connecting checks endpoints, ports, type, single input and DAG without changing prior drafts', () => {
  const g = graph([node('a', 'text', 'abc'), node('b', 'bytes', '12,14'), node('r', 'reverse'),
    node('s', 'reverse'), node('out1', 'output')], [], ['out1'])
  expectFailure(connect(g, edge('missing', 'r')), 'ENDPOINT')
  expectFailure(connect(g, edge('b', 'r', 'in', 'missing')), 'PORT')
  expectFailure(connect(g, edge('a', 'r')), 'TYPE')
  expectFailure(connect(g, edge('r', 'r')), 'CYCLE')
  const first = connect(g, edge('r', 's'))
  assert.ok(first.ok)
  expectFailure(connect(first.value, edge('b', 's')), 'DUPLICATE_INPUT')
  expectFailure(connect(first.value, edge('s', 'r')), 'CYCLE')
  assert.equal(g.edges.length, 0)
})

test('running rejects missing inputs, unlisted or unused nodes, illegal feeds and budget overflow', () => {
  const g = sample()
  expectFailure(validateGraph({ ...g, edges: g.edges.slice(1) }), 'MISSING_INPUT')
  expectFailure(validateGraph({ ...g, nodes: [...g.nodes, node('spare', 'int', '0')] }), 'UNUSED_NODE')
  expectFailure(validateGraph({ ...g, nodes: [...g.nodes, node('out2', 'output')] }), 'MISSING_OUTPUT')
  expectFailure(validateGraph(g, -1), 'BUDGET')
  const cost = g.nodes.reduce((sum, block) => sum + ops[block.type].baseCost, 0)
  if (cost > 0) expectFailure(validateGraph(g, cost - 1), 'BUDGET')
  expectFailure(runGraph(g, { nonexistent: '23' }), 'FEED')
  expectFailure(runGraph(g, { asciiA: '23' }), 'FEED')
  expectFailure(runGraph(g, { sourceA: 23 }), 'FEED')
  const invalidSource = runGraph(g, { sourceA: '65,256,66' })
  expectFailure(invalidSource, 'VALUE_RANGE')
  assert.equal(invalidSource.node, 'sourceA')
  const filterGraph = graph([node('src', 'bytes', '1,2,3'), node('filter1', 'filter', 'bad comparison'), node('sink1', 'output')],
    [edge('src', 'filter1'), edge('filter1', 'sink1')], ['sink1'])
  const badParam = runGraph(filterGraph)
  expectFailure(badParam, 'PARAM_FORMAT')
  assert.equal(badParam.node, 'filter1')
  expectFailure(runGraph(g, undefined, { cancelled: () => true }), 'CANCELLED')
  expectFailure(runGraph(g, undefined, { timeoutMs: 0 }), 'TIMEOUT')
})

test('run uses independent source feeds and deterministic topological output', () => {
  const g = sample()
  const baseline = JSON.stringify(g)
  assert.deepEqual(planExecution(g).value, ['sourceA', 'reverseA', 'asciiA', 'sinkA'])
  const a = runGraph(g)
  assert.ok(a.ok)
  assert.deepEqual(a.value.outputs, ['CBA'])
  assert.deepEqual(a.value.values.reverseA.out, [67, 66, 65])
  assert.deepEqual(runGraph(g, { sourceA: '103,103,86,71,34,43,121' }).value.outputs, ['y+"GVgg'])
  assert.equal(JSON.stringify(g), baseline)
  assert.deepEqual(runGraph(g), a)
})

test('multiple typed output ports and explicit output order are preserved', () => {
  const g = graph([node('src', 'bytes', '1,2,3'), node('q', 'queue'), node('head', 'output'), node('rest', 'output')],
    [edge('src', 'q'), edge('q', 'head', 'in', 'head'), edge('q', 'rest', 'in', 'rest')], ['rest', 'head'])
  const run = runGraph(g)
  assert.ok(run.ok)
  assert.deepEqual(run.value.outputs, [[2, 3], 1])
  assert.deepEqual(run.value.values.q, { head: 1, rest: [2, 3] })
})

test('the 1 MiB UTF-8 value limit includes byte length, not only JS string length', () => {
  const exact = 'a'.repeat(graphLimits.outputBytes)
  const larger = '界'.repeat(Math.floor(graphLimits.outputBytes / 3) + 1)
  const build = text => graph([node('src', 'text', text), node('end', 'output')], [edge('src', 'end')], ['end'])
  const accepted = runGraph(build(exact))
  assert.ok(accepted.ok)
  assert.equal(accepted.value.outputs[0].length, graphLimits.outputBytes)
  assert.ok(larger.length < graphLimits.outputBytes)
  expectFailure(parseGraph(JSON.stringify(build(larger))), 'SIZE')
  expectFailure(runGraph(build(exact), { src: larger }), 'SIZE')
})
