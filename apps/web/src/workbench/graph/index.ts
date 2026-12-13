import type { Block, Edge, Failure, Graph, Kind, Operation, Result, Run, Value } from '../types.ts'
import { OperationError, ops } from '../ops/index.ts'
import { byteLength, graphTextLimit, GraphJsonError, parseGraphJson } from './strict.ts'

export const graphLimits = Object.freeze({
  nodes: 100, edges: 200, outputBytes: 1024 * 1024, textBytes: graphTextLimit, defaultBudget: 100, hardRunMs: 5_000,
})
const coordinates = { x: 3_000, y: 2_000 }
const validId = (raw: unknown): raw is string =>
  typeof raw === 'string' && raw.length <= 48 && /^[A-Za-z]/.test(raw) && !/[^A-Za-z0-9_-]/.test(raw)
    && !Object.hasOwn(Object.prototype, raw) && raw !== 'prototype'

const ok = <T>(value: T): Result<T> => ({ ok: true, value })
const fail = (code: string, zh: string, en: string, node?: string): Failure =>
  ({ ok: false, code, message: [zh, en], ...(node === undefined ? {} : { node }) })
const formatFailure = () => fail('FORMAT', '图需要有效的 JSON 对象和固定字段。', 'Use a valid JSON graph with the documented fields.')
const sizeFailure = () => fail('SIZE', '图或参数超出大小限制。', 'The graph or its parameters exceed the size limit.')

function record(raw: unknown, fields?: readonly string[]): Record<string, unknown> | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const proto: unknown = Object.getPrototypeOf(raw)
  if (proto !== Object.prototype && proto !== null) return null
  const keys = Reflect.ownKeys(raw)
  if (fields && keys.length !== fields.length) return null
  const pairs: [string, unknown][] = []
  for (const key of keys) {
    if (typeof key !== 'string' || (fields && !fields.includes(key))) return null
    const property = Object.getOwnPropertyDescriptor(raw, key)
    if (!property?.enumerable || !('value' in property)) return null
    pairs.push([key, property.value])
  }
  return Object.fromEntries(pairs)
}

function array(raw: unknown, max: number): unknown[] | null {
  if (!Array.isArray(raw) || raw.length > max || Reflect.ownKeys(raw).length !== raw.length + 1) return null
  const parsed: unknown[] = []
  for (let i = 0; i < raw.length; i++) {
    const prop = Object.getOwnPropertyDescriptor(raw, i)
    if (!prop?.enumerable || !('value' in prop)) return null
    parsed.push(prop.value)
  }
  return parsed
}

interface GraphIndex {
  graph: Graph
  order: string[]
  blocks: Map<string, Block>
  operations: Map<string, Operation>
  inputs: Map<string, Edge>
  cost: number
}
const inputKey = (id: string, port: string) => id + ':' + port
const column = (value: unknown, limit: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= limit
const costAmount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

function analyze(raw: unknown): Result<GraphIndex> {
  try { return analyzeData(raw) } catch { return formatFailure() }
}
function analyzeData(raw: unknown): Result<GraphIndex> {
  const shape = record(raw, ['nodes', 'edges', 'outputs'])
  if (!shape) return formatFailure()
  if (Array.isArray(shape.nodes) && shape.nodes.length > graphLimits.nodes
    || Array.isArray(shape.edges) && shape.edges.length > graphLimits.edges
    || Array.isArray(shape.outputs) && shape.outputs.length > graphLimits.nodes) return sizeFailure()
  const nodes = array(shape.nodes, graphLimits.nodes)
  const edges = array(shape.edges, graphLimits.edges)
  const outputs = array(shape.outputs, graphLimits.nodes)
  if (!nodes || !edges || !outputs) return formatFailure()

  const graph: Graph = { nodes: [], edges: [], outputs: [] }
  const blocks = new Map<string, Block>()
  const operations = new Map<string, Operation>()
  const inDegree = new Map<string, number>()
  const outward = new Map<string, string[]>()
  const inputs = new Map<string, Edge>()
  let cost = 0
  let paramBytes = 0
  for (const rawNode of nodes) {
    const item = record(rawNode, ['id', 'type', 'x', 'y', 'param'])
    if (!item) return formatFailure()
    const { id, type, x, y, param } = item
    if (!validId(id) || !validId(type) || !column(x, coordinates.x) || !column(y, coordinates.y)
      || typeof param !== 'string') return formatFailure()
    if (blocks.has(id)) return fail('DUPLICATE_NODE', '节点 ID 重复：' + id, 'Duplicate node ID: ' + id, id)
    if (!Object.hasOwn(ops, type)) {
      return fail('UNKNOWN_TYPE', '未知节点类型：' + type, 'Unknown node type: ' + type, id)
    }
    const op = ops[type]
    if (!op || !costAmount(op.baseCost) || !Number.isSafeInteger(cost + op.baseCost)) {
      return fail('COST', '运算节点费用无效。', 'The operation has an invalid cost.', id)
    }
    if (param.length > graphLimits.outputBytes) return sizeFailure()
    const bytes = byteLength(param)
    paramBytes += bytes
    if (bytes > graphLimits.outputBytes || paramBytes > graphLimits.textBytes) return sizeFailure()
    if (op.defaultParam === undefined && param !== '') {
      return fail('PARAM', '此节点没有可编辑参数。', 'This node does not take a parameter.', id)
    }
    const entry: Block = { id, type, x, y, param }
    graph.nodes.push(entry)
    blocks.set(id, entry)
    operations.set(id, op)
    inDegree.set(id, 0)
    outward.set(id, [])
    cost += op.baseCost
  }

  for (const rawEdge of edges) {
    const item = record(rawEdge, ['fromNode', 'fromPort', 'toNode', 'toPort'])
    if (!item) return formatFailure()
    const { fromNode, fromPort, toNode, toPort } = item
    if (!validId(fromNode) || !validId(fromPort) || !validId(toNode) || !validId(toPort)) return formatFailure()
    if (fromNode === toNode) return fail('CYCLE', '不能把节点连回自身。', 'A node cannot connect to itself.', toNode)
    const source = operations.get(fromNode)
    const destination = operations.get(toNode)
    if (!source || !destination) return fail('ENDPOINT', '连线包含不存在的节点。', 'An edge refers to a missing node.', toNode)
    const from = source.outputs.find(port => port.id === fromPort)
    const to = destination.inputs.find(port => port.id === toPort)
    if (!from || !to) return fail('PORT', '连线必须从实际输出连接到实际输入。', 'Connect a real output port to a real input port.', toNode)
    if (to.type !== 'Any' && from.type !== to.type) {
      return fail('TYPE', '类型不匹配：' + from.type + ' → ' + to.type, 'Type mismatch: ' + from.type + ' → ' + to.type, toNode)
    }
    const address = inputKey(toNode, toPort)
    if (inputs.has(address)) {
      return fail('DUPLICATE_INPUT', '一个输入端口只允许一条连线。', 'An input port accepts only one connection.', toNode)
    }
    const edge = { fromNode, fromPort, toNode, toPort }
    graph.edges.push(edge)
    inputs.set(address, edge)
    inDegree.set(toNode, inDegree.get(toNode)! + 1)
    outward.get(fromNode)!.push(toNode)
  }

  const seenOutputs = new Set<string>()
  for (const id of outputs) {
    if (!validId(id)) return formatFailure()
    if (blocks.get(id)?.type !== 'output' || seenOutputs.has(id)) {
      return fail('OUTPUT', '输出列表必须使用不重复的输出节点。', 'The output list must contain distinct Output nodes.', id)
    }
    seenOutputs.add(id)
    graph.outputs.push(id)
  }

  // Kahn: queue order is deterministic by node list and insertion order of edges.
  const first = graph.nodes.filter(node => inDegree.get(node.id) === 0).map(node => node.id)
  const order: string[] = []
  for (let i = 0; i < first.length; i++) {
    const id = first[i]!
    order.push(id)
    for (const next of outward.get(id)!) {
      const nextDegree = inDegree.get(next)! - 1
      inDegree.set(next, nextDegree)
      if (nextDegree === 0) first.push(next)
    }
  }
  if (order.length !== graph.nodes.length) return fail('CYCLE', '不能建立闭环。', 'Connections must not form a cycle.')
  return ok({ graph, order, blocks, operations, inputs, cost })
}

function ready(index: GraphIndex, budget: number): Failure | undefined {
  if (!costAmount(budget) || index.cost > budget) {
    return fail('BUDGET', '运算费用超出预算。', 'The graph exceeds its compute budget.')
  }
  if (index.graph.outputs.length === 0) {
    return fail('MISSING_OUTPUT', '至少添加并登记一个输出节点。', 'Add at least one Output node and list it as an output.')
  }
  const outputIds = new Set(index.graph.outputs)
  for (const block of index.graph.nodes) {
    if (block.type === 'output' && !outputIds.has(block.id)) {
      return fail('MISSING_OUTPUT', '输出节点未登记。', 'An Output node is not listed.', block.id)
    }
    const op = index.operations.get(block.id)!
    for (const port of op.inputs) {
      if (!index.inputs.has(inputKey(block.id, port.id))) {
        return block.type === 'output' ? fail('OUTPUT_NOT_CONNECTED', '输出节点没有连线。', 'An Output node has no incoming connection.', block.id)
          : fail('MISSING_INPUT', '缺少输入：' + port.id, 'Missing input: ' + port.id, block.id)
      }
    }
  }
  // Walk backward from outputs. Nodes disconnected from all deliverables are not
  // runnable, even when their own ports are locally complete (e.g. idle sources).
  const upstream = new Map<string, string[]>()
  for (const edge of index.graph.edges) {
    const sources = upstream.get(edge.toNode)
    if (sources) sources.push(edge.fromNode)
    else upstream.set(edge.toNode, [edge.fromNode])
  }
  const used = new Set(index.graph.outputs)
  const queue = [...used]
  for (let i = 0; i < queue.length; i++) {
    for (const id of upstream.get(queue[i]!) ?? []) {
      if (!used.has(id)) { used.add(id); queue.push(id) }
    }
  }
  const unused = index.graph.nodes.find(node => !used.has(node.id))
  if (unused) return fail('UNUSED_NODE', '节点未连入任何输出。', 'A node does not feed any output.', unused.id)
}

export function validateDraft(raw: unknown): Result<Graph> {
  const result = analyze(raw)
  return result.ok ? ok(result.value.graph) : result
}
export function parseGraph(raw: string): Result<Graph> {
  try { return validateDraft(parseGraphJson(raw)) }
  catch (error) { return error instanceof GraphJsonError && error.code === 'SIZE' ? sizeFailure() : formatFailure() }
}
export const importGraph = parseGraph

export function exportGraph(g: Graph): string {
  const checked = validateDraft(g)
  if (!checked.ok) throw Error(checked.message[1])
  const text = JSON.stringify(checked.value)
  if (text.length > graphLimits.textBytes || byteLength(text) > graphLimits.textBytes) throw Error(sizeFailure().message[1])
  return text
}

export function connect(g: Graph, edge: Edge): Result<Graph> {
  const existing = validateDraft(g)
  if (!existing.ok) return existing
  return validateDraft({ ...existing.value, edges: [...existing.value.edges, edge] })
}

export function validateGraph(g: Graph, budget: number = graphLimits.defaultBudget): Result<string[]> {
  const result = analyze(g)
  if (!result.ok) return result
  return ready(result.value, budget) ?? ok(result.value.order)
}
export const planExecution = validateGraph

function cloneValue<T extends Value>(value: T): T {
  return (Array.isArray(value) ? value.map(item => Array.isArray(item) ? [...item] : item) : value) as T
}
const numberElement = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw)
function valueMatches(value: unknown, kind: Kind | 'Any'): value is Value {
  switch (kind) {
    case 'Text': return typeof value === 'string'
    case 'Int': return typeof value === 'number' && Number.isSafeInteger(value)
    case 'Bool': return typeof value === 'boolean'
    case 'Any': return typeof value === 'string' || typeof value === 'boolean'
      || (typeof value === 'number' && Number.isSafeInteger(value))
      || valueMatches(value, 'Sequence') || valueMatches(value, 'Matrix')
  }
  const candidate = array(value, graphLimits.outputBytes)
  if (!candidate) return false
  if (kind === 'Matrix' || kind === 'Grid') {
    let width: number | undefined
    let total = 0
    for (const row of candidate) {
      const cells = array(row, graphLimits.outputBytes)
      if (!cells || (width !== undefined && cells.length !== width)) return false
      width = cells.length
      total += width
      if (total > graphLimits.outputBytes || !cells.every(cell => numberElement(cell)
        && (kind === 'Matrix' || Number.isSafeInteger(cell)))) return false
    }
    return true
  }
  return candidate.every(cell => typeof cell === 'number' && Number.isSafeInteger(cell)
    && (kind === 'BitArray' ? cell === 0 || cell === 1 : kind === 'ByteArray' ? cell >= 0 && cell <= 255 : true))
}
function fitsOutput(value: Value): boolean {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.length <= graphLimits.outputBytes && byteLength(text) <= graphLimits.outputBytes
}

export interface RunOptions {
  budget?: number
  timeoutMs?: number
  cancelled?: () => boolean
}
export function runGraph(g: Graph, feeds?: Record<string, string>, options: RunOptions = {}): Result<Run> {
  const timeoutMs = options.timeoutMs ?? graphLimits.hardRunMs
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return fail('TIMEOUT', '工作台执行已超时。', 'Workbench execution timed out.')
  const deadline = performance.now() + Math.min(graphLimits.hardRunMs, timeoutMs)
  const interrupted = (): Failure | undefined => {
    if (options.cancelled?.()) return fail('CANCELLED', '已取消执行。', 'Execution cancelled.')
    if (performance.now() >= deadline) return fail('TIMEOUT', '工作台执行已超时。', 'Workbench execution timed out.')
  }
  try {
    const stop = interrupted()
    if (stop) return stop
    const result = analyze(g)
    if (!result.ok) return result
    const index = result.value
    const notReady = ready(index, options.budget ?? graphLimits.defaultBudget)
    if (notReady) return notReady
    const feedValues = new Map<string, string>()
    if (feeds !== undefined) {
      const clean = record(feeds)
      if (!clean || Object.keys(clean).length > graphLimits.nodes) {
        return fail('FEED', '测试输入必须是源节点的文本参数。', 'Trial feeds must be textual source parameters.')
      }
      for (const [id, value] of Object.entries(clean)) {
        const source = index.operations.get(id)
        if (!source || source.inputs.length || source.defaultParam === undefined || typeof value !== 'string') {
          return fail('FEED', '测试输入必须对应现有源节点。', 'Trial feeds must target existing source nodes.', id)
        }
        if (value.length > graphLimits.outputBytes || byteLength(value) > graphLimits.outputBytes) return sizeFailure()
        feedValues.set(id, value)
      }
    }

    const values = new Map<string, Record<string, Value>>()
    const outputs = new Map<string, Value>()
    for (const id of index.order) {
      const stop = interrupted()
      if (stop) return stop
      const block = index.blocks.get(id)!
      const op = index.operations.get(id)!
      const ports: [string, Value][] = []
      for (const port of op.inputs) {
        const incoming = index.inputs.get(inputKey(id, port.id))!
        const stored = values.get(incoming.fromNode)?.[incoming.fromPort]
        if (stored === undefined || !valueMatches(stored, port.type)) {
          return fail('VALUE', '上游数据不符合输入类型。', 'Upstream data does not match the input type.', id)
        }
        ports.push([port.id, cloneValue(stored)])
      }
      const inp: Record<string, Value> = Object.fromEntries(ports)
      let produced: unknown
      try { produced = op.run(inp, feedValues.get(id) ?? block.param) } catch (error) {
        const stop = interrupted()
        if (stop) return stop
        if (error instanceof OperationError) return fail(error.code, error.messagePair[0], error.messagePair[1], id)
        return fail('RUN', '运算失败，检查参数与输入。', 'Operation failed. Check its parameters and inputs.', id)
      }
      const stopAfter = interrupted()
      if (stopAfter) return stopAfter
      const output = record(produced, op.outputs.map(port => port.id))
      if (!output) return fail('VALUE', '运算未返回规定的输出端口。', 'An operation did not provide the declared outputs.', id)
      const published: [string, Value][] = []
      for (const port of op.outputs) {
        const value = output[port.id]
        if (!valueMatches(value, port.type)) {
          return fail('VALUE', '运算结果与声明类型不符。', 'An operation returned a value of the wrong type.', id)
        }
        if (!fitsOutput(value)) {
          return fail('OUTPUT_SIZE', '单个输出超过 1 MiB。', 'One output exceeds 1 MiB.', id)
        }
        published.push([port.id, cloneValue(value)])
      }
      values.set(id, Object.fromEntries(published))
      if (block.type === 'output') {
        const input = inp.in
        if (input === undefined) return fail('OUTPUT_NOT_CONNECTED', '没有输出值。', 'The Output node did not receive a value.', id)
        outputs.set(id, cloneValue(input))
      }
    }
    const last = interrupted()
    return last ?? ok({
      values: Object.fromEntries(values), outputs: index.graph.outputs.map(id => outputs.get(id)!),
      cost: index.cost, order: index.order,
    })
  } catch {
    return fail('RUN', '工作台未能完成执行。', 'The workbench could not complete execution.')
  }
}
