import { rng } from '../random.ts'
import type { Engine, Pair, SolveStatus } from '../types.ts'

export type NodeId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H'
export type Edge = readonly [from: NodeId, to: NodeId]
export interface Graph { nodes: NodeId[]; edges: Edge[] }
const alphabet = [...'ABCDEFGH'] as NodeId[]
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

export function parseGraph(spec: string): Graph | undefined {
  if (spec.length > 4096) return
  let raw: unknown
  try { raw = JSON.parse(spec) } catch { return }
  if (!object(raw) || !Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) return
  const { nodes, edges } = raw
  if ((nodes.length !== 7 && nodes.length !== 8) || edges.length > 56) return
  const allowed = alphabet.slice(0, nodes.length)
  if (!nodes.every((node, i) => node === allowed[i])) return
  const clean: Edge[] = []
  const seen = new Set<string>()
  for (const value of edges) {
    if (!Array.isArray(value) || value.length !== 2) return
    const [a, b] = value as [NodeId, NodeId]
    if (!allowed.includes(a) || !allowed.includes(b) || a === b || seen.has(a + b)) return
    clean.push([a, b])
    seen.add(a + b)
  }
  return { nodes: allowed, edges: clean }
}

function shuffle<T>(values: T[], random: () => number): T[] {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const swap = values[i]!
    values[i] = values[j]!
    values[j] = swap
  }
  return values
}

export function generate(seed: number): string {
  const random = rng(seed)
  const nodes = alphabet.slice(0, random() < 0.5 ? 7 : 8)
  const hidden = shuffle([...nodes], random)
  const layers = hidden.map(id => [id])
  // Merged adjacent ranks are freely reorderable. Directed edges cross layers
  // forward only; complete joins between consecutive layers keep one component.
  const gap = 1 + Math.floor(random() * (nodes.length - 3))
  const morphology = Math.floor(random() * 5)
  if (morphology > 0) {
    layers[gap]!.push(...layers.splice(gap + 1, 1)[0]!)
    if (morphology > 2) {
      const candidates = layers.map((_, i) => i).filter(i =>
        i > 0 && i < layers.length - 2 && layers[i]!.length === 1 && layers[i + 1]!.length === 1)
      if (candidates.length) {
        const second = candidates[Math.floor(random() * candidates.length)]!
        layers[second]!.push(...layers.splice(second + 1, 1)[0]!)
      }
    }
  }
  const edges: Edge[] = []
  for (let a = 0; a < layers.length; a++) {
    for (let b = a + 1; b < layers.length; b++) {
      for (const from of layers[a]!) for (const to of layers[b]!) {
        if (b === a + 1 || random() < 0.16) edges.push([from, to])
      }
    }
  }
  edges.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]))
  return JSON.stringify({ nodes, edges })
}

export function draftNodes(graph: Graph, draft: string): NodeId[] | undefined {
  if (draft.length > graph.nodes.length) return
  const nodes = [...draft] as NodeId[]
  return new Set(nodes).size === nodes.length && nodes.every(id => graph.nodes.includes(id)) ? nodes : undefined
}

export function check(spec: string, draft: string): true | Pair {
  const graph = parseGraph(spec)
  if (!graph) return ['排程数据损坏。', 'The dependency data is invalid.']
  const order = draftNodes(graph, draft)
  if (!order) return ['排程包含重复或未知机件。', 'The queue contains a repeated or unknown job.']
  // Concrete-position validation is independent of the solver’s bitmask.
  const positions = new Map(order.map((id, i) => [id, i]))
  for (const [from, to] of graph.edges) {
    const before = positions.get(from)
    const after = positions.get(to)
    if (after !== undefined && (before === undefined || before >= after)) return [
      `${to} 提前了：先启动 ${from}。`,
      `${to} starts too early. Start ${from} first.`,
    ]
  }
  return order.length === graph.nodes.length ? true : ['还有机件未入队。', 'Queue every job before submitting.']
}

export function solve(spec: string, expired: () => boolean): { status: SolveStatus; witnesses: string[] } {
  if (expired()) return { status: 'TIMEOUT', witnesses: [] }
  const graph = parseGraph(spec)
  if (!graph) return { status: 'UNKNOWN', witnesses: [] }
  const { nodes, edges } = graph
  const before = nodes.map(() => 0)
  for (const [from, to] of edges) {
    const target = nodes.indexOf(to)
    before[target] = before[target]! | (1 << nodes.indexOf(from))
  }
  const targetMask = (1 << nodes.length) - 1
  const witnesses: string[] = []
  let timedOut = false
  function search(placed: number, prefix: string): void {
    if (expired()) { timedOut = true; return }
    if (placed === targetMask) { witnesses.push(prefix); return }
    for (let i = 0; i < nodes.length; i++) {
      const next = 1 << i
      if (!(placed & next) && (before[i]! & placed) === before[i]) search(placed | next, prefix + nodes[i]!)
      if (witnesses.length >= 2 || timedOut) return
    }
  }
  search(0, '')
  if (timedOut || expired()) return { status: 'TIMEOUT', witnesses: [] }
  if (witnesses.length >= 2) return { status: 'MULTIPLE', witnesses }
  return { status: witnesses.length === 1 ? 'UNIQUE' : 'UNSAT', witnesses }
}

export const engine: Engine = {
  id: 'order',
  generate,
  initial() { return '' },
  isDraft(spec, draft) {
    const graph = parseGraph(spec)
    return !!graph && draftNodes(graph, draft) !== undefined
  },
  check,
  solve,
}
