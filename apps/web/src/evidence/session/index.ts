import { create, extend, validate } from '../graph/index.ts'
import type { Graph, Slot } from '../types.ts'

/** Past is oldest-first; future is nearest-first. Acquisitions are not undone. */
export interface History { past: Graph[]; graph: Graph; future: Graph[] }
export type StorageStatus = 'new' | 'saved' | 'memory' | 'corrupt'
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
type Scope = { slot: Slot; ids: readonly string[] }
type Stored = { ids: readonly string[]; history: History; raw?: string; memory: boolean }

export const storageKeyPrefix = 'decode.evidence.session.v1.'
export const historyLimit = 40
const cache = new Map<Slot, Stored>()
const status = new Map<Slot, StorageStatus>()
const authorized = new WeakMap<History, Scope>()
const envelopeLimit = 2 * 1024 * 1024
const getStorage = (): StoragePort | undefined => globalThis.localStorage
const isSlot = (slot: Slot): boolean => slot === 'demo' || slot === 'case'

function isKnownId(slot: Slot, id: unknown): id is string {
  return typeof id === 'string' && id.length === 3 && (slot === 'demo'
    ? /^D0[1-5]$/.test(id) : /^P(?:0[1-9]|[1-3][0-9]|40)$/.test(id))
}

function idsFor(slot: Slot, ids: readonly string[]): string[] {
  return [...new Set(ids.filter(id => isKnownId(slot,id)))].sort()
}

const record = (input: unknown): input is Record<string,unknown> =>
  input !== null && typeof input === 'object' && !Array.isArray(input)

function copy(g: Graph): Graph {
  return {
    nodes:g.nodes.map(({id,x,y,group}) => ({id,x,y,group})),
    edges:g.edges.map(({id,from,to,type}) => ({id,from,to,type})),
  }
}

function identify(history: History, scope: Scope): History {
  authorized.set(history,scope)
  return history
}

function snapshot(raw: unknown, ids: readonly string[]): Graph | null {
  try {
    const result = validate(raw,ids)
    return result.ok ? copy(result.value) : null
  } catch {
    return null
  }
}

function validatedHistory(raw: unknown, ids: readonly string[]): History | null {
  if (!record(raw)) return null
  const { past, graph, future } = raw
  if (!Array.isArray(past) || !Array.isArray(future) || past.length + future.length + 1 > historyLimit) return null
  const frames: Graph[] = []
  let previous: string | undefined
  for (const item of [...past,graph,...future]) {
    const frame = snapshot(item,ids)
    if (!frame) return null
    const key = JSON.stringify(frame)
    if (key === previous) return null
    previous = key
    frames.push(frame)
  }
  return { past:frames.slice(0,past.length), graph:frames[past.length]!, future:frames.slice(past.length+1) }
}

function fingerprint(raw: string): string {
  let value = 0x811c9dc5
  for (let i = 0; i < raw.length; i++) value = Math.imul(value ^ raw.charCodeAt(i),0x01000193)
  return (value >>> 0).toString(16).padStart(8,'0')
}

function encode(slot: Slot, history: History): string {
  return JSON.stringify({ version:1, slot, hash:fingerprint(JSON.stringify(history)), history })
}

function decode(slot: Slot, raw: string): Stored | undefined {
  if (raw.length > envelopeLimit) return undefined
  try {
    const value: unknown = JSON.parse(raw)
    if (!record(value) || value.version !== 1 || value.slot !== slot || !record(value.history) ||
      !record(value.history.graph) || value.hash !== fingerprint(JSON.stringify(value.history))) return undefined
    const nodes = value.history.graph.nodes
    if (!Array.isArray(nodes) || nodes.length > (slot === 'demo' ? 5 : 40)) return undefined
    // ID grants come from previous verified acquisitions, never campaign payloads.
    const seen = new Set<string>()
    for (const pin of nodes) {
      if (!record(pin) || !isKnownId(slot,pin.id) || seen.has(pin.id)) return undefined
      seen.add(pin.id)
    }
    const ids = [...seen].sort()
    const history = validatedHistory(value.history,ids)
    return history ? { ids,history,raw,memory:false } : undefined
  } catch {
    return undefined
  }
}

function read(slot: Slot): Stored | undefined {
  const previous = cache.get(slot)
  if (previous?.memory) {
    status.set(slot,'memory')
    return previous
  }
  let raw: string | null
  try {
    const storage = getStorage()
    if (!storage) {
      status.set(slot,'memory')
      return previous
    }
    raw = storage.getItem(storageKeyPrefix + slot)
  } catch {
    status.set(slot,'memory')
    return previous
  }
  if (raw === null) {
    cache.delete(slot)
    status.set(slot,'new')
    return undefined
  }
  if (previous && previous.raw === raw) {
    status.set(slot,'saved')
    return previous
  }
  const candidate = typeof raw === 'string' ? decode(slot,raw) : undefined
  if (!candidate) {
    cache.delete(slot)
    status.set(slot,'corrupt')
    return undefined
  }
  cache.set(slot,candidate)
  status.set(slot,'saved')
  return candidate
}

export function storageStatus(slot: Slot): StorageStatus { return status.get(slot) ?? 'new' }

/** Resolve these saved identifiers against the trusted catalog before opening. */
export function rememberedIds(slot: Slot): string[] {
  return isSlot(slot) ? [...(read(slot)?.ids ?? [])] : []
}

function expand(history: History, ids: readonly string[]): History {
  // Apply an acquisition to every frame so undo cannot revoke an awarded ID.
  const add = (frame: Graph) => copy(extend(copy(frame),ids))
  return { past:history.past.map(add), graph:add(history.graph), future:history.future.map(add) }
}

export function open(slot: Slot, allowedIds: readonly string[]): History {
  const ids = isSlot(slot) ? idsFor(slot,allowedIds) : []
  const scope = {slot,ids}
  const previous = isSlot(slot) ? read(slot) : undefined
  if (previous && previous.ids.every(id => ids.includes(id))) {
    return identify(expand(previous.history,ids),scope)
  }
  if (previous) status.set(slot,'corrupt')
  return identify({ past:[], graph:create(ids), future:[] },scope)
}

export function commit(history: History, next: Graph): History {
  const scope = authorized.get(history)
  if (!scope) return history
  const current = snapshot(history.graph,scope.ids)
  const candidate = snapshot(next,scope.ids)
  if (!current || !candidate || JSON.stringify(current) === JSON.stringify(candidate)) return history
  return identify({
    past:[...history.past,current].slice(1-historyLimit), graph:candidate, future:[],
  },scope)
}

export function undo(history: History): History {
  const scope = authorized.get(history)
  const previous = history.past.at(-1)
  if (!scope || !previous) return history
  return identify({ past:history.past.slice(0,-1), graph:copy(previous), future:[copy(history.graph),...history.future] },scope)
}

export function redo(history: History): History {
  const scope = authorized.get(history)
  const next = history.future[0]
  if (!scope || !next) return history
  return identify({ past:[...history.past,copy(history.graph)], graph:copy(next), future:history.future.slice(1) },scope)
}

/** Only the bridge/shell calls this after checking which archives were awarded. */
export function acquire(history: History, ids: readonly string[]): History {
  const scope = authorized.get(history)
  if (!scope) return history
  const allowed = idsFor(scope.slot,[...scope.ids,...ids])
  if (allowed.length === scope.ids.length) return history
  const safeHistory = validatedHistory(history,scope.ids)
  if (!safeHistory) return history
  return identify(expand(safeHistory,allowed),{ slot:scope.slot,ids:allowed })
}

export function save(slot: Slot, history: History): boolean {
  const scope = authorized.get(history)
  if (!isSlot(slot) || !scope || scope.slot !== slot) return false
  const snapshot = validatedHistory(history,scope.ids)
  if (!snapshot) return false
  const previous = read(slot)
  if (previous && !previous.ids.every(id => scope.ids.includes(id))) return false
  const raw = encode(slot,snapshot)
  if (previous?.raw === raw && storageStatus(slot) === 'saved') return true
  cache.set(slot,{ ids:scope.ids, history:snapshot, memory:true })
  if (raw.length <= envelopeLimit) {
    try {
      const storage = getStorage()
      if (storage) {
        storage.setItem(storageKeyPrefix + slot,raw)
        cache.set(slot,{ ids:scope.ids, history:snapshot, raw, memory:false })
        status.set(slot,'saved')
        return true
      }
    } catch { /* Quota and browser access errors keep the newest graph in memory. */ }
  }
  status.set(slot,'memory')
  return false
}
