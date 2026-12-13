import { parseGraph } from '../graph/index.ts'
import type { Graph } from '../types.ts'

/** Future snapshots are nearest-first; past snapshots are oldest-first. */
export interface History { past: Graph[]; graph: Graph; future: Graph[]; solved: boolean }
export type StorageStatus = 'new' | 'saved' | 'corrupt' | 'memory'
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
type CacheEntry = { history: History; raw?: string; volatile: boolean }

export const storageKeyPrefix = 'decode.workbench.session.v1.'
export const historyLimit = 40
const envelopeLimit = 2 * 1024 * 1024
const keys = new Set(['free', 't1', 't2', 't3'])
const cache = new Map<string, CacheEntry>()
const state = new Map<string, StorageStatus>()

const storage = (): StoragePort | undefined => globalThis.localStorage
const empty = (): Graph => ({ nodes: [], edges: [], outputs: [] })
const record = (value: unknown): value is Record<string,unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

function copyGraph(graph: Graph): Graph {
  const nodes = graph.nodes.map(({id,type,x,y,param}) => ({id,type,x,y,param}))
  const edges = graph.edges.map(({fromNode,fromPort,toNode,toPort}) => ({fromNode,fromPort,toNode,toPort}))
  return {nodes, edges, outputs:[...graph.outputs]}
}

function copyHistory(history: History): History {
  return { past: history.past.map(copyGraph), graph: copyGraph(history.graph), future: history.future.map(copyGraph), solved: history.solved }
}

function graphSnapshot(value: unknown): {graph:Graph; text:string} | null {
  if (!record(value)) return null
  try {
    const graph = parseGraph(JSON.stringify(value))
    if (!graph.ok) return null
    const copy = copyGraph(graph.value)
    return {graph:copy, text:JSON.stringify(copy)}
  } catch {
    return null
  }
}

function validatedHistory(value: unknown): History | null {
  if (!record(value)) return null
  const { past, graph, future, solved } = value
  if (!Array.isArray(past) || !Array.isArray(future) || typeof solved !== 'boolean' ||
    past.length + future.length + 1 > historyLimit) return null
  const all = [...past, graph, ...future].map(graphSnapshot)
  const snapshots: Graph[] = []
  for (const [i, item] of all.entries()) {
    if (!item || (i > 0 && item.text === all[i - 1]?.text)) return null
    snapshots.push(item.graph)
  }
  return { past:snapshots.slice(0,past.length), graph:snapshots[past.length]!, future:snapshots.slice(past.length+1), solved }
}

// Non-cryptographic checksum to reject accidental damage. This is not a claim
// that profile data on the player's own computer is tamper-proof.
function fingerprint(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function encode(id: string, history: History): string {
  const body = JSON.stringify(history)
  return JSON.stringify({version:1,id,checksum:fingerprint(body),history})
}

function decode(id: string, raw: string): History | null {
  if (raw.length > envelopeLimit) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (!record(value) || value.version !== 1 || value.id !== id || !record(value.history) ||
      value.checksum !== fingerprint(JSON.stringify(value.history))) return null
    return validatedHistory(value.history)
  } catch {
    return null
  }
}

function read(id: string): CacheEntry | undefined {
  const last = cache.get(id)
  if (last?.volatile) {
    state.set(id,'memory')
    return last
  }
  let raw: string | null
  try {
    const adapter = storage()
    if (!adapter) {
      state.set(id,'memory')
      return last
    }
    raw = adapter.getItem(storageKeyPrefix + id)
  } catch {
    state.set(id,'memory')
    return last
  }
  if (raw === null) {
    cache.delete(id)
    state.set(id,'new')
    return undefined
  }
  if (last && last.raw === raw) {
    state.set(id,'saved')
    return last
  }
  const history = typeof raw === 'string' ? decode(id,raw) : null
  if (!history) {
    cache.delete(id)
    state.set(id,'corrupt')
    return undefined
  }
  const next = { history, raw, volatile:false }
  cache.set(id,next)
  state.set(id,'saved')
  return next
}

export function storageStatus(id: string): StorageStatus {
  return state.get(id) ?? 'new'
}

export function open(id: string, initial: Graph): History {
  const previous = keys.has(id) ? read(id) : undefined
  if (previous) return copyHistory(previous.history)
  return { past:[], graph:graphSnapshot(initial)?.graph ?? empty(), future:[], solved:false }
}

export function commit(history: History, graph: Graph): History {
  const previous = graphSnapshot(history.graph)
  const next = graphSnapshot(graph)
  if (!previous || !next || previous.text === next.text) return history
  return {
    past:[...history.past, previous.graph].slice(1-historyLimit), graph:next.graph,
    future:[], solved:history.solved,
  }
}

export function undo(history: History): History {
  const previous = history.past.at(-1)
  if (!previous) return history
  return { ...history, past:history.past.slice(0,-1), graph:copyGraph(previous), future:[copyGraph(history.graph),...history.future] }
}

export function redo(history: History): History {
  const next = history.future[0]
  if (!next) return history
  return { ...history, past:[...history.past,copyGraph(history.graph)], graph:copyGraph(next), future:history.future.slice(1) }
}

// The latest work survives a failed storage write for the lifetime of the page.
// The caller can still accurately distinguish persistent and temporary edits.
export function save(id: string, history: History): boolean {
  if (!keys.has(id)) return false
  const snapshot = validatedHistory(history)
  if (!snapshot) return false
  const last = read(id)
  if (last?.history.solved) snapshot.solved = true
  const raw = encode(id,snapshot)
  if (last && last.raw === raw && storageStatus(id) === 'saved') return true
  cache.set(id,{ history:snapshot, volatile:true })
  if (raw.length <= envelopeLimit) {
    try {
      const adapter = storage()
      if (adapter) {
        adapter.setItem(storageKeyPrefix + id,raw)
        cache.set(id,{ history:snapshot, raw, volatile:false })
        state.set(id,'saved')
        return true
      }
    } catch { /* Browser security and quota failures are temporary-session only. */ }
  }
  state.set(id,'memory')
  return false
}
