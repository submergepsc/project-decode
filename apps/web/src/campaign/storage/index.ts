import type { Route } from '../engine/run'

type Sector = Route['sector']
const schema = 1
const limit = 1024 * 1024
const utf8 = new TextEncoder()

// Noncryptographic integrity check for local exports; typed campaign data still
// has to be validated by the consumer before applying a decoded snapshot.
const crcTable = Array.from({ length: 256 }, (_, i) => {
  let n = i
  for (let b = 0; b < 8; b++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})

function digest(raw: string): string {
  let crc = 0xffffffff
  for (const b of utf8.encode(raw)) crc = crcTable[(crc ^ b) & 0xff]! ^ (crc >>> 8)
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0')
}

function ensureSize(raw: string) {
  if (raw.length > limit || utf8.encode(raw).length > limit) throw new Error('SAVE_TOO_LARGE')
}

function json(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (item === null || typeof item === 'string' || typeof item === 'boolean' || typeof item === 'object'
      || (typeof item === 'number' && Number.isFinite(item))) return item
    throw new Error('SAVE_NOT_JSON')
  })
}

export function encodeSave(payload: unknown, sector: Sector = 'r01'): string {
  const format = 'project-decode/' + sector
  const body = json(payload)
  ensureSize(body)
  const raw = `{"format":"${format}","schema":${schema},"checksum":"${digest(body)}","payload":${body}}`
  ensureSize(raw)
  return raw
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

export function decodeSave(raw: string, sector: Sector = 'r01'): unknown {
  const format = 'project-decode/' + sector
  ensureSize(raw)
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error('SAVE_CORRUPT')
  }
  if (!isRecord(value) || value.format !== format || value.schema !== schema) throw new Error('SAVE_SCHEMA')
  if (!Object.hasOwn(value, 'payload') || typeof value.checksum !== 'string' || !/^[0-9a-f]{8}$/.test(value.checksum)) {
    throw new Error('SAVE_CORRUPT')
  }
  try {
    if (digest(json(value.payload)) !== value.checksum) throw new Error('SAVE_CORRUPT')
  } catch {
    throw new Error('SAVE_CORRUPT')
  }
  return value.payload
}

const slotStore = 'saves'
const slotKey = 'single'

interface Slot {
  revision: number
  latest: string
  previous?: string
}

export interface SaveSnapshot {
  revision: number
  payload: unknown
  recovered?: true
}

function parseSlot(raw: unknown): Slot | null {
  if (raw === undefined) return null
  if (!isRecord(raw) || typeof raw.revision !== 'number' || !Number.isSafeInteger(raw.revision) || raw.revision < 1) {
    throw new Error('SAVE_CORRUPT')
  }
  // A damaged latest payload is recoverable as long as its revision survived.
  return {
    revision: raw.revision,
    latest: typeof raw.latest === 'string' ? raw.latest : '',
    previous: typeof raw.previous === 'string' ? raw.previous : undefined,
  }
}

function recover(slot: Slot, sector: Sector): { encoded: string; payload: unknown; recovered?: true } {
  try {
    return { encoded: slot.latest, payload: decodeSave(slot.latest, sector) }
  } catch {
    if (slot.previous === undefined) throw new Error('SAVE_CORRUPT')
    return { encoded: slot.previous, payload: decodeSave(slot.previous, sector), recovered: true }
  }
}

type Edition = 'classic' | 'guided'
function open(sector: Sector, edition: Edition): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const prefix = edition === 'guided' ? 'project-decode-guided-' : 'project-decode-'
    const dbRequest = indexedDB.open(prefix + sector, 1)
    let blocked = false
    dbRequest.onblocked = () => {
      blocked = true
      reject(new Error('SAVE_BLOCKED'))
    }
    dbRequest.onupgradeneeded = () => {
      dbRequest.result.createObjectStore(slotStore)
    }
    dbRequest.onerror = () => reject(dbRequest.error ?? new Error('SAVE_UNAVAILABLE'))
    dbRequest.onsuccess = () => {
      const db = dbRequest.result
      db.onversionchange = () => db.close()
      if (blocked) db.close()
      else resolve(db)
    }
  })
}

function transact<T>(db: IDBDatabase, mode: IDBTransactionMode, read: (store: IDBObjectStore, slot: Slot | null) => T): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(slotStore, mode)
    const store = tx.objectStore(slotStore)
    let result: T
    let failure: unknown
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('SAVE_ABORTED'))
    tx.oncomplete = () => resolve(result)
    const get = store.get(slotKey)
    get.onsuccess = () => {
      try {
        result = read(store, parseSlot(get.result))
      } catch (error) {
        failure = error
        tx.abort()
      }
    }
  })
}

export async function loadSave(sector: Sector = 'r01', edition: Edition = 'classic'): Promise<SaveSnapshot | null> {
  const db = await open(sector, edition)
  try {
    return await transact(db, 'readonly', (_store, slot) => {
      if (!slot) return null
      const { payload, recovered } = recover(slot, sector)
      return recovered ? { revision: slot.revision, payload, recovered } : { revision: slot.revision, payload }
    })
  } finally {
    db.close()
  }
}

export async function saveGame(payload: unknown, expectedRevision: number, sector: Sector = 'r01', edition: Edition = 'classic'): Promise<number> {
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new Error('SAVE_REVISION')
  const latest = encodeSave(payload, sector)
  const db = await open(sector, edition)
  try {
    return await transact(db, 'readwrite', (store, slot) => {
      // Read/compare/write happens under the same IndexedDB transaction lock,
      // so two callers with the same expected revision cannot both commit.
      const current = slot?.revision ?? 0
      if (expectedRevision !== current) throw new Error('CONFLICT')
      const revision = current + 1
      if (!Number.isSafeInteger(revision)) throw new Error('SAVE_REVISION')
      let previous: string | undefined
      if (slot) {
        try { previous = recover(slot, sector).encoded } catch { /* Preserve only valid copies. */ }
      }
      store.put({ revision, latest, previous } satisfies Slot, slotKey)
      return revision
    })
  } finally {
    db.close()
  }
}
